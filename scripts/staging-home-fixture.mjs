// Render-only HST02 contract. No registry, daemon or live inputs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixtureEnv } from './staging-env-fixture.mjs';
import { readPrivateStagingEnv } from './staging-env-preflight.mjs';
import { identity, targets } from './full-stack-release.mjs';
import { canonicalRepository } from './repository-identity.mjs';
import { validateStagingDigestModel } from './staging-digest-fixture.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = 'ovranto-staging-home';
const appPorts = { api: 3001, landing: 3002, web: 3000, trainer: 3004, admin: 3003 };
const dependencies = ['postgres', 'redis', 'mailpit'];
const appFiles = ['compose.prod.yaml', 'compose.full-stack.yaml', 'compose.staging.candidate.yaml'];
const integrationFiles = [
  ...appFiles,
  'compose.staging.stateful.yaml',
  'compose.staging.mail.yaml',
  'compose.staging.integration.yaml',
];
const logging = { driver: 'local', options: { 'max-size': '10m', 'max-file': '3' } };

function validateHome(model, baseline, appModel) {
  // Only these explicitly enumerated lifecycle/edge changes are allowed.
  const expected = structuredClone(baseline);
  expected['x-home'] = { profiles: ['home-candidate'], restart: 'unless-stopped', logging };
  for (const [name, service] of Object.entries(expected.services)) {
    if (name === 'migrate') continue;
    service.profiles = ['home-candidate'];
    service.restart = 'unless-stopped';
    service.logging = logging;
    if (Object.hasOwn(appPorts, name)) service.ports = appModel.services[name].ports;
  }
  assert.deepEqual(model, expected);
  assert.equal(model.name, project);
  assert.deepEqual(
    Object.keys(model.services).sort(),
    [...Object.keys(appPorts), ...dependencies, 'migrate'].sort(),
  );
  assert.deepEqual(Object.keys(model.networks), ['default']);
  assert.equal(model.networks.default.name, project + '_default');
  assert.equal(model.networks.default.internal, true);
  assert.ok(!model.networks.default.external);
  assert.deepEqual(Object.keys(model.volumes).sort(), ['avatars', 'staging-db', 'staging-redis']);
  for (const [key, volume] of Object.entries(model.volumes)) {
    assert.equal(volume.name, project + '_' + key);
    assert.ok(!volume.external && !volume.driver_opts);
  }
  const published = new Set();
  for (const [name, service] of Object.entries(model.services)) {
    assert.match(service.image, /@sha256:[a-f0-9]{64}$/);
    assert.equal(service.pull_policy, 'never');
    assert.ok(
      !service.build && !service.privileged && !service.container_name && !service.network_mode,
    );
    assert.deepEqual(Object.keys(service.networks), ['default']);
    for (const mount of service.volumes ?? []) {
      assert.ok(mount.type === 'volume' || (mount.type === 'bind' && mount.read_only));
      assert.ok(!String(mount.source).includes('docker.sock'));
    }
    if (Object.hasOwn(appPorts, name)) {
      assert.equal(service.ports.length, 1);
      const port = service.ports[0];
      assert.equal(port.host_ip, '127.0.0.1');
      assert.equal(Number(port.published), appPorts[name]);
      assert.equal(port.target, 3000);
      assert.equal(port.protocol, 'tcp');
      assert.ok(!published.has(port.published));
      published.add(port.published);
    } else {
      assert.ok(!service.ports?.length);
    }
    assert.ok(!Object.hasOwn(service.depends_on ?? {}, 'migrate'));
    if (name === 'migrate') {
      assert.deepEqual(service.profiles, ['ops']);
      assert.equal(service.restart, 'no');
    } else {
      assert.deepEqual(service.profiles, ['home-candidate']);
      assert.equal(service.restart, 'unless-stopped');
      assert.deepEqual(service.logging, logging);
    }
  }
  assert.equal(published.size, 5);
}

async function verify() {
  const directory = await mkdtemp(join(tmpdir(), 'ovranto-home-render-'));
  try {
    const path = join(directory, '.env.staging');
    await writeFile(path, await makeFixtureEnv(), { mode: 0o600, flag: 'wx' });
    const values = await readPrivateStagingEnv(directory);
    // Nonexistent synthetic image digests and mount paths: no actual credentials/certificates.
    const images = Object.fromEntries(
      Object.entries(targets(identity(canonicalRepository, 'a'.repeat(40), '1'))).map(
        ([component, tag], i) => [
          component,
          tag.split(':')[0] + '@sha256:' + String(i + 1).repeat(64),
        ],
      ),
    );
    const env = {
      PATH: process.env.PATH,
      HOME: directory,
      LANG: 'C',
      STAGING_BOOTSTRAP_PASSWORD: randomBytes(32).toString('hex'),
      STAGING_DB_PASSWORD: new URL(values.DATABASE_URL).password,
      STAGING_REDIS_PASSWORD: new URL(values.REDIS_URL).password,
      STAGING_REDIS_ACL_FILE: join(directory, 'users.acl'),
      STAGING_MAIL_DIR: directory,
      ...Object.fromEntries(
        Object.entries(images).map(([key, ref]) => [
          'STAGING_' + key.toUpperCase() + '_IMAGE',
          ref,
        ]),
      ),
    };
    const render = (files, profiles, environment = env) =>
      JSON.parse(
        execFileSync(
          'docker',
          [
            'compose',
            '--project-name',
            project,
            '--env-file',
            path,
            ...files.flatMap((file) => ['-f', 'infra/docker/' + file]),
            ...profiles.flatMap((profile) => ['--profile', profile]),
            'config',
            '--format',
            'json',
          ],
          {
            cwd: root,
            env: environment,
            encoding: 'utf8',
            timeout: 30_000,
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        ),
      );
    const app = render(appFiles, ['staging-candidate', 'ops']);
    validateStagingDigestModel(app, project, images, values, canonicalRepository);
    const baseline = render(integrationFiles, [
      'staging-candidate',
      'ops',
      'stateful-candidate',
      'mail-candidate',
    ]);
    const files = [...integrationFiles, 'compose.staging.home.yaml'];
    const model = render(files, ['home-candidate', 'ops']);
    validateHome(model, baseline, app);
    const mutations = [
      (m) => {
        m.services.api.image = 'latest';
      },
      (m) => {
        m.services.api.ports[0].host_ip = '0.0.0.0';
      },
      (m) => {
        m.services.web.ports[0].published = m.services.api.ports[0].published;
      },
      (m) => {
        m.services.postgres.ports = [{ host_ip: '127.0.0.1', published: '5432', target: 5432 }];
      },
      (m) => {
        m.volumes['staging-db'].external = true;
      },
      (m) => {
        m.volumes.avatars.name = 'dev_avatars';
      },
      (m) => {
        m.networks.default.internal = false;
      },
      (m) => {
        m.services.migrate.restart = 'always';
      },
      (m) => {
        m.services.api.depends_on.migrate = { condition: 'service_completed_successfully' };
      },
      (m) => {
        m.services.api.environment.TRUSTED_PROXY_CIDRS = '0.0.0.0/0';
      },
      (m) => {
        m.services.web.build = { context: '.' };
      },
      (m) => {
        m.services.redis.restart = 'no';
      },
    ];
    for (const mutate of mutations) {
      const invalid = structuredClone(model);
      mutate(invalid);
      assert.throws(() => validateHome(invalid, baseline, app));
    }
    const missing = { ...env };
    delete missing.STAGING_RUNTIME_IMAGE;
    assert.throws(() => render(files, ['home-candidate', 'ops'], missing));
    console.log(
      'Home staging Compose render PASS: five loopback ports, private dependencies, persistent project state, explicit migration, 13 negative cases.',
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

try {
  await verify();
} catch {
  process.stderr.write('Synthetic home staging Compose contract rejected.\n');
  process.exitCode = 1;
}
