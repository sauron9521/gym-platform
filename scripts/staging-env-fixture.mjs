// Test-only input generation and read-only Compose rendering. Never starts Docker services.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPrivateStagingEnv } from './staging-env-preflight.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export async function makeFixtureEnv() {
  const random = () => randomBytes(32).toString('hex');
  return (
    (
      await readFile(new URL('../infra/proxy/staging.env.example', import.meta.url), 'utf8')
    ).trimEnd() +
    '\n' +
    [
      'DATABASE_URL=postgresql://ovranto_staging:' + random() + '@postgres:5432/ovranto_staging',
      'REDIS_URL=redis://:' + random() + '@redis:6379',
      'JWT_SECRET=' + random(),
      'SMTP_URL=smtps://staging:' + random() + '@mailpit:465',
      'MAIL_FROM=fixture@example.test',
    ].join('\n') +
    '\n'
  );
}

export async function verifyComposeFixture() {
  const directory = await mkdtemp(join(tmpdir(), 'ovranto-staging-env-'));
  try {
    const path = join(directory, '.env.staging');
    await writeFile(path, await makeFixtureEnv(), { mode: 0o600, flag: 'wx' });
    const values = await readPrivateStagingEnv(directory);
    // Never inherit application configuration, COMPOSE_* or registry credentials.
    const env = { PATH: process.env.PATH, HOME: directory, LANG: 'C' };
    const project = 'ovranto-staging-env-' + randomBytes(8).toString('hex');
    const rendered = execFileSync(
      'docker',
      [
        'compose',
        '--project-name',
        project,
        '--env-file',
        path,
        '-f',
        'infra/docker/compose.prod.yaml',
        '-f',
        'infra/docker/compose.full-stack.yaml',
        '--profile',
        'ops',
        'config',
        '--format',
        'json',
      ],
      { cwd: root, env, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const config = JSON.parse(rendered);
    assert.equal(config.name, project);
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
      'SMTP_RECIPIENT_ALLOWLIST',
      'NOTIFICATION_DISPATCH_ENABLED',
      'HTTP_METRICS_ENABLED',
    ]) {
      assert.ok(config.services.api.environment[key] === values[key]);
    }
    assert.ok(config.services.migrate.environment.DATABASE_URL === values.DATABASE_URL);
    assert.deepEqual(Object.keys(config.services.migrate.environment).sort(), [
      'DATABASE_URL',
      'NODE_ENV',
    ]);
    for (const service of ['landing', 'web', 'trainer', 'admin']) {
      for (const key of ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'SMTP_URL', 'MAIL_FROM'])
        assert.ok(!Object.hasOwn(config.services[service].environment ?? {}, key));
    }
    for (const [service, port] of Object.entries({
      api: '3001',
      web: '3000',
      landing: '3002',
      admin: '3003',
      trainer: '3004',
    })) {
      assert.ok(config.services[service].ports.length === 1);
      assert.ok(
        config.services[service].ports[0].host_ip === '127.0.0.1' &&
          String(config.services[service].ports[0].published) === port,
      );
    }
    assert.ok(
      config.volumes.avatars.name === project + '_avatars' && !config.volumes.avatars.external,
    );
    // Only synthetic files existed and none of the rendered values were printed.
    console.log(
      'Staging environment Compose fixture PASS: literal values, secret scope, loopback ports and project volume isolation.',
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await verifyComposeFixture();
  } catch {
    process.stderr.write('Synthetic staging Compose contract rejected.\n');
    process.exitCode = 1;
  }
}
