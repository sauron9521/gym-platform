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
import { project, appFiles, integrationFiles, validateHome } from './staging-home-model.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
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
    validateHome(model, baseline);
    const mutations = [
      (m) => {
        m.services.api.image = 'latest';
      },
      (m) => {
        m.services.api.ports = [{ host_ip: '0.0.0.0', published: '3001', target: 3000 }];
      },
      (m) => {
        m.services.web.networks.default.ipv4_address = m.services.api.networks.default.ipv4_address;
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
        m.services.redis.restart = 'unless-stopped';
      },
      (m) => {
        m.networks.default.ipam.config[0].subnet = '172.30.0.0/16';
      },
      (m) => {
        m.services.api.networks.default.ipv4_address = '172.30.240.128';
      },
    ];
    for (const mutate of mutations) {
      const invalid = structuredClone(model);
      mutate(invalid);
      assert.throws(() => validateHome(invalid, baseline));
    }
    const missing = { ...env };
    delete missing.STAGING_RUNTIME_IMAGE;
    assert.throws(() => render(files, ['home-candidate', 'ops'], missing));
    console.log(
      'Home staging Compose render PASS: fixed private application IPs, no published ports, persistent project state, explicit migration, 15 negative cases.',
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
