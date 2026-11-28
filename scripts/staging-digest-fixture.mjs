// Offline Compose contract; no image pull, deployment or migration.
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

const root = fileURLToPath(new URL('../', import.meta.url));
const services = {
  api: 'runtime',
  migrate: 'migrate',
  landing: 'landing',
  web: 'web',
  trainer: 'trainer',
  admin: 'admin',
};
const ports = { api: '3001', web: '3000', landing: '3002', admin: '3003', trainer: '3004' };

export function validateStagingDigestModel(model, project, images, values) {
  assert.equal(model.name, project);
  assert.deepEqual(Object.keys(model.services).sort(), Object.keys(services).sort());
  for (const [name, component] of Object.entries(services)) {
    const service = model.services[name];
    const ref = images[component];
    assert.match(
      ref,
      /^ghcr\.io\/sauron9521\/gym-platform-full-stack-[a-z]+@sha256:[a-f0-9]{64}$/,
    );
    assert.equal(ref.split('@')[0], 'ghcr.io/sauron9521/gym-platform-full-stack-' + component);
    assert.equal(service.image, ref);
    assert.ok(!service.build);
    assert.equal(service.pull_policy, 'never');
    assert.deepEqual(service.profiles, [name === 'migrate' ? 'ops' : 'staging-candidate']);
    assert.ok(!service.container_name);
    assert.ok(!service.privileged);
    for (const volume of service.volumes ?? []) {
      assert.equal(volume.type, 'volume');
      assert.equal(name, 'api');
      assert.equal(volume.source, 'avatars');
      assert.equal(volume.target, '/app/uploads/avatars');
    }
    if (name === 'migrate') {
      assert.ok(!service.ports?.length);
      assert.equal(service.restart, 'no');
      assert.deepEqual(Object.keys(service.environment).sort(), ['DATABASE_URL', 'NODE_ENV']);
      assert.ok(service.environment.DATABASE_URL === values.DATABASE_URL);
    } else {
      assert.equal(service.ports.length, 1);
      assert.equal(service.ports[0].host_ip, '127.0.0.1');
      assert.equal(String(service.ports[0].published), ports[name]);
      assert.equal(service.ports[0].target, 3000);
    }
    if (name !== 'api' && name !== 'migrate') {
      for (const key of ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'SMTP_URL', 'MAIL_FROM']) {
        assert.ok(!Object.hasOwn(service.environment ?? {}, key));
      }
    }
  }
  assert.equal(new Set(Object.values(images).map((ref) => ref.split('@')[1])).size, 6);
  const api = model.services.api.environment;
  for (const key of [
    'DATABASE_URL',
    'REDIS_URL',
    'JWT_SECRET',
    'SMTP_URL',
    'MAIL_FROM',
    'JWT_ISSUER',
    'APP_URL',
    'ADMIN_APP_URL',
    'TRAINER_APP_URL',
    'CORS_ORIGINS',
  ]) {
    assert.ok(api[key] === values[key]);
  }
  for (const key of [
    'NOTIFICATION_DISPATCH_ENABLED',
    'NOTIFICATION_EMAIL_ENABLED',
    'HTTP_METRICS_ENABLED',
  ]) {
    assert.equal(api[key], 'false');
  }
  assert.equal(api.NOTIFICATION_RETENTION_MODE, 'off');
  assert.equal(api.TRUSTED_PROXY_CIDRS, '');
  assert.equal(api.SMTP_RECIPIENT_ALLOWLIST, 'fixture@example.test');
  assert.deepEqual(Object.keys(model.volumes), ['avatars']);
  assert.equal(model.volumes.avatars.name, project + '_avatars');
  assert.ok(!model.volumes.avatars.external);
  assert.deepEqual(Object.keys(model.networks), ['default']);
  assert.equal(model.networks.default.name, project + '_default');
  assert.ok(!model.networks.default.external);
}

async function main() {
  const directory = await mkdtemp(join(tmpdir(), 'ovranto-staging-digests-'));
  try {
    const path = join(directory, '.env.staging');
    await writeFile(path, await makeFixtureEnv(), { mode: 0o600, flag: 'wx' });
    const values = await readPrivateStagingEnv(directory);
    const source = identity('sauron9521/gym-platform', 'a'.repeat(40), '1');
    const imageTargets = targets(source);
    // Deliberately nonexistent synthetic digest values; not registry evidence.
    const images = Object.fromEntries(
      Object.entries(imageTargets).map(([component, tag], i) => [
        component,
        tag.split(':')[0] + '@sha256:' + String(i + 1).repeat(64),
      ]),
    );
    const project = 'ovranto-staging-digests-' + randomBytes(8).toString('hex');
    const env = {
      PATH: process.env.PATH,
      HOME: directory,
      LANG: 'C',
      ...Object.fromEntries(
        Object.entries(images).map(([component, ref]) => [
          'STAGING_' + component.toUpperCase() + '_IMAGE',
          ref,
        ]),
      ),
    };
    const args = [
      'compose',
      '--project-name',
      project,
      '--env-file',
      path,
      '-f',
      'infra/docker/compose.prod.yaml',
      '-f',
      'infra/docker/compose.full-stack.yaml',
      '-f',
      'infra/docker/compose.staging.candidate.yaml',
      '--profile',
      'staging-candidate',
      '--profile',
      'ops',
      'config',
      '--format',
      'json',
    ];
    const model = JSON.parse(
      execFileSync('docker', args, {
        cwd: root,
        env,
        encoding: 'utf8',
        timeout: 30_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    validateStagingDigestModel(model, project, images, values);
    const invalid = structuredClone(model);
    invalid.services.api.image = 'gym-platform-api:latest';
    assert.throws(() => validateStagingDigestModel(invalid, project, images, values));
    const build = structuredClone(model);
    build.services.web.build = { context: '.' };
    assert.throws(() => validateStagingDigestModel(build, project, images, values));
    const exposure = structuredClone(model);
    exposure.services.api.ports[0].host_ip = '0.0.0.0';
    assert.throws(() => validateStagingDigestModel(exposure, project, images, values));
    const missing = { ...env };
    delete missing.STAGING_RUNTIME_IMAGE;
    assert.throws(() =>
      execFileSync('docker', args, {
        cwd: root,
        env: missing,
        encoding: 'utf8',
        timeout: 30_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    console.log('Staging digest-only Compose fixture PASS; no image pull or deployment.');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await main();
  } catch {
    process.stderr.write('Staging digest-only Compose fixture rejected.\n');
    process.exitCode = 1;
  }
}
