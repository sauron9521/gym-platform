import assert from 'node:assert/strict';
import { test } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHomeInputs } from './staging-home-inputs.mjs';
import { loadHomeModel } from './staging-home-model.mjs';
import { components, targets, identity } from './full-stack-release.mjs';
import { canonicalRepository } from './repository-identity.mjs';

test('renders persistent model from independently generated private inputs without Docker daemon', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'home-model-'));
  try {
    const input = join(dir, 'inputs');
    await createHomeInputs(input);
    const refs = Object.fromEntries(
      Object.entries(targets(identity(canonicalRepository, 'a'.repeat(40), '1'))).map(
        ([key, tag], i) => [key, tag.split(':')[0] + '@sha256:' + String(i + 1).repeat(64)],
      ),
    );
    assert.equal(Object.keys(refs).length, components.length);
    const context = await loadHomeModel(input, refs);
    assert.equal(context.model.name, 'ovranto-staging-home');
    assert.equal(context.model.services.api.image, refs.runtime);
    assert.equal(
      context.model.services.api.environment.DATABASE_URL,
      context.model.services.migrate.environment.DATABASE_URL,
    );
    assert.ok(context.model.services.api.volumes.some((v) => v.source === join(input, 'smtp.crt')));
    assert.equal(context.prefix[1], 'unix:///var/run/docker.sock');
    assert.equal(context.environment.STAGING_MAIL_DIR, input);
    assert.ok(!Object.hasOwn(context.environment, 'DOCKER_HOST'));
    await assert.rejects(loadHomeModel(input, { ...refs, runtime: 'latest' }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
