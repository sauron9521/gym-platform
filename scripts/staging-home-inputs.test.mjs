import assert from 'node:assert/strict';
import { chmod, link, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { test } from 'vitest';
import { createHomeInputs, checkHomeInputs } from './staging-home-inputs.mjs';
import { readPrivateStagingEnv } from './staging-env-preflight.mjs';

test('creates independent private candidates and refuses overwrite', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'ovranto-home-inputs-'));
  try {
    const a = join(parent, 'a');
    const b = join(parent, 'b');
    await createHomeInputs(a);
    await createHomeInputs(b);
    await checkHomeInputs(a);
    await checkHomeInputs(b);
    const x = await readPrivateStagingEnv(a);
    const y = await readPrivateStagingEnv(b);
    for (const key of ['DATABASE_URL', 'REDIS_URL', 'SMTP_URL', 'JWT_SECRET'])
      assert.notEqual(x[key], y[key]);
    const original = await readFile(join(a, '.env.staging'));
    await assert.rejects(createHomeInputs(a));
    assert.deepEqual(await readFile(join(a, '.env.staging')), original);
    assert.notDeepEqual(
      await readFile(join(a, '.env.bootstrap')),
      await readFile(join(b, '.env.bootstrap')),
    );
    await chmod(parent, 0o755);
    await assert.rejects(createHomeInputs(join(parent, 'c')));
    await assert.rejects(checkHomeInputs(a));
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test('rejects drift, credential reuse, unsafe modes and links, stale certificates and unexpected files', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'ovranto-home-check-'));
  try {
    const directory = join(parent, 'bundle');
    await createHomeInputs(directory);
    const path = (name) => join(directory, name);
    const replace = async (name, changed, mode) => {
      const original = await readFile(path(name));
      await chmod(path(name), 0o600);
      await writeFile(path(name), changed);
      await chmod(path(name), mode);
      await assert.rejects(checkHomeInputs(directory));
      await chmod(path(name), 0o600);
      await writeFile(path(name), original);
      await chmod(path(name), mode);
    };
    await replace('users.acl', 'user default on nopass +@all\n', 0o444);
    await replace('smtp.auth', 'staging:wrong\n', 0o444);
    const values = await readPrivateStagingEnv(directory);
    await replace(
      '.env.bootstrap',
      'STAGING_BOOTSTRAP_PASSWORD=' + values.JWT_SECRET + '\n',
      0o600,
    );
    await replace('smtp.key', 'not a key', 0o444);
    const other = join(parent, 'other');
    await createHomeInputs(other);
    await replace('smtp.key', await readFile(join(other, 'smtp.key')), 0o444);
    await replace('smtp.crt', await readFile(join(other, 'smtp.crt')), 0o444);
    await chmod(path('.env.bootstrap'), 0o644);
    await assert.rejects(checkHomeInputs(directory));
    await chmod(path('.env.bootstrap'), 0o600);
    await link(path('smtp.auth'), join(parent, 'hardlink'));
    await assert.rejects(checkHomeInputs(directory));
    await rm(join(parent, 'hardlink'));
    await symlink(directory, join(parent, 'alias'));
    await assert.rejects(checkHomeInputs(join(parent, 'alias')));
    await assert.rejects(createHomeInputs(join(parent, 'alias', 'new')));
    await mkdir(path('unexpected'));
    await assert.rejects(checkHomeInputs(directory));
    await rm(path('unexpected'), { recursive: true });
    await assert.rejects(checkHomeInputs(directory, Date.now() + 80 * 86_400_000));
    await checkHomeInputs(directory);
    const secret = values.JWT_SECRET;
    await writeFile(path('.env.bootstrap'), 'STAGING_BOOTSTRAP_PASSWORD=' + secret + '\n');
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ['scripts/staging-home-inputs.mjs', 'check-candidate', directory],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
        ),
      (error) => {
        assert.equal(error.status, 1);
        assert.ok(!error.stderr.includes(secret) && !error.stdout.includes(secret));
        return true;
      },
    );
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});
