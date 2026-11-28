import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, rm, symlink, link, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { test } from 'vitest';
import { makeFixtureEnv } from './staging-env-fixture.mjs';
import {
  parseLiteralEnv,
  validateStagingEnv,
  readPrivateStagingEnv,
} from './staging-env-preflight.mjs';

test('accepts the exact synthetic staging contract and literal dotenv subset', async () => {
  const text = await makeFixtureEnv();
  const env = await validateStagingEnv(text);
  assert.equal(env.JWT_ISSUER, 'https://api-staging.ovranto.com');
  assert.equal(env.SMTP_RECIPIENT_ALLOWLIST, 'fixture@example.test');
  assert.equal(env.TRUSTED_PROXY_CIDRS, '');
  assert.deepEqual(parseLiteralEnv('A=literal\nB=\n'), { A: 'literal', B: '' });
});

test('rejects production endpoints, flags, environment overrides and ambiguous dotenv', async () => {
  const text = await makeFixtureEnv();
  const values = parseLiteralEnv(text);
  for (const invalid of [
    text.replace('app-staging.ovranto.com', 'app.ovranto.com'),
    text.replace('api-staging.ovranto.com', 'api.ovranto.com'),
    text.replace('@postgres:5432', '@prod-db:5432'),
    text.replace('/ovranto_staging\n', '/production\n'),
    text.replace('@redis:6379', '@production-redis:6379'),
    text.replace('@mailpit:465', '@external-smtp.invalid:465'),
    text.replace('smtps://', 'smtp://'),
    text.replace('SMTP_RECIPIENT_ALLOWLIST=fixture@example.test', 'SMTP_RECIPIENT_ALLOWLIST='),
    text.replace('MAIL_FROM=fixture@example.test', 'MAIL_FROM=operator@example.test'),
    text.replace('NOTIFICATION_DISPATCH_ENABLED=false', 'NOTIFICATION_DISPATCH_ENABLED=true'),
    text.replace('HTTP_METRICS_ENABLED=false', 'HTTP_METRICS_ENABLED=true'),
    text.replace('TRUSTED_PROXY_CIDRS=', 'TRUSTED_PROXY_CIDRS=0.0.0.0/0'),
    text.replace('API_PORT=3001', 'API_PORT=9999'),
    text + 'COMPOSE_PROJECT_NAME=production\n',
    text + 'MFA_ENCRYPTION_KEYS=unsupported\n',
    text + 'JWT_SECRET=' + values.JWT_SECRET + '\n',
    text.replace('JWT_SECRET=' + values.JWT_SECRET, 'JWT_SECRET=${PROD_SECRET}'),
    text.replace('JWT_SECRET=' + values.JWT_SECRET, 'JWT_SECRET="quoted"'),
    text.replace('JWT_SECRET=' + values.JWT_SECRET, 'JWT_SECRET=' + 'a'.repeat(64)),
    text.replace(
      'JWT_SECRET=' + values.JWT_SECRET,
      'JWT_SECRET=' + new URL(values.DATABASE_URL).password,
    ),
    text.replace(/^JWT_SECRET=.*\n/m, ''),
  ])
    await assert.rejects(validateStagingEnv(invalid));
});

test('requires private directory, file ownership/mode and single regular file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ovranto-env-test-'));
  const path = join(dir, '.env.staging');
  const text = await makeFixtureEnv();
  try {
    await writeFile(path, text, { mode: 0o600 });
    assert.ok(await readPrivateStagingEnv(dir));
    await chmod(path, 0o640);
    await assert.rejects(readPrivateStagingEnv(dir));
    await chmod(path, 0o600);
    await chmod(dir, 0o750);
    await assert.rejects(readPrivateStagingEnv(dir));
    await chmod(dir, 0o700);
    await link(path, join(dir, 'hardlink'));
    await assert.rejects(readPrivateStagingEnv(dir));
    await rm(join(dir, 'hardlink'));
    await rm(path);
    await writeFile(join(dir, 'target'), text, { mode: 0o600 });
    await symlink(join(dir, 'target'), path);
    await assert.rejects(readPrivateStagingEnv(dir));
    await rm(path);
    await mkdir(path, { mode: 0o700 });
    await assert.rejects(readPrivateStagingEnv(dir));
    await rm(path, { recursive: true });
    await writeFile(path, 'x'.repeat(16_385), { mode: 0o600 });
    await assert.rejects(readPrivateStagingEnv(dir));
    await mkdir(join(dir, 'real'), { mode: 0o700 });
    await symlink(join(dir, 'real'), join(dir, 'alias'));
    await assert.rejects(readPrivateStagingEnv(join(dir, 'alias')));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('CLI rejects invalid input without exposing secret material', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ovranto-env-cli-'));
  try {
    const text = await makeFixtureEnv();
    const secret = parseLiteralEnv(text).JWT_SECRET;
    const path = join(dir, '.env.staging');
    await writeFile(path, text + 'UNSUPPORTED=' + secret + '\n', { mode: 0o600 });
    let rejected = false;
    try {
      execFileSync(process.execPath, ['scripts/staging-env-preflight.mjs', dir], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      rejected = true;
      assert.equal(e.status, 1);
      assert.equal(e.stdout, '');
      assert.equal(e.stderr, 'Private staging environment rejected; no deployment authorized.\n');
    }
    assert.ok(rejected);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
