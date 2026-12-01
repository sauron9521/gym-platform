import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  validateApiDigest,
  identifyApiDigest,
  validateApiDigestPair,
  validateApiForwardPair,
  validateApiForwardDigests,
  validateApiHostCandidate,
} from './api-digest-identity.mjs';
import { legacyRepository, canonicalRepository, artifactIdentity } from './repository-identity.mjs';
import { validateIdentity } from './production-digest-guard.mjs';
import { validateStagingRequest } from './staging-smoke.mjs';
import { validateUpgradeRequest } from './staging-upgrade-rollback.mjs';

const pair = (repository, offset = 1) => ({
  runtime: artifactIdentity(repository).runtime + '@sha256:' + offset.toString(16).repeat(64),
  migrate: artifactIdentity(repository).migrate + '@sha256:' + (offset + 1).toString(16).repeat(64),
  sourceSha: (offset + 2).toString(16).repeat(40),
  publishSha: (offset + 3).toString(16).repeat(40),
});
const hostEnv = (target, previous = 'none') => ({
  DEPLOY_RUNTIME_IMAGE: target.runtime,
  DEPLOY_MIGRATE_IMAGE: target.migrate,
  SOURCE_SHA: target.sourceSha,
  PUBLISH_SHA: target.publishSha,
  EXPECTED_CURRENT_IMAGE: previous,
});
test.each([legacyRepository, canonicalRepository])(
  'exact runtime/migrate digest pair in %s',
  (repo) => {
    const p = pair(repo);
    assert.equal(identifyApiDigest(p.runtime, 'runtime').repository, repo);
    assert.equal(validateApiDigestPair(p, repo).digests.length, 2);
    for (const mutate of [
      (x) => {
        x.runtime = x.migrate;
      },
      (x) => {
        x.runtime = x.runtime.replace('ghcr.io', 'docker.io');
      },
      (x) => {
        x.runtime = x.runtime.replace('sauron9521', 'other');
      },
      (x) => {
        x.migrate = x.migrate.replace(
          repo,
          repo === legacyRepository ? canonicalRepository : legacyRepository,
        );
      },
      (x) => {
        x.runtime += '@sha256:' + 'a'.repeat(64);
      },
      (x) => {
        x.runtime = x.runtime.split('@')[0] + ':latest';
      },
      (x) => {
        x.runtime = x.runtime.toUpperCase();
      },
      (x) => {
        x.migrate = x.migrate.split('@')[0] + '@' + x.runtime.split('@')[1];
      },
      (x) => {
        delete x.migrate;
      },
    ]) {
      const bad = structuredClone(p);
      mutate(bad);
      assert.throws(() => validateApiDigestPair(bad, repo));
    }
    assert.throws(() => validateApiDigest(p.runtime, 'unknown', repo));
  },
);
test.each([
  [legacyRepository, legacyRepository],
  [legacyRepository, canonicalRepository],
  [canonicalRepository, canonicalRepository],
])('forward pair %s -> %s with explicit current name', (a, b) => {
  const prev = pair(a),
    target = pair(b, 7);
  assert.deepEqual(validateApiForwardPair(prev, target, canonicalRepository), {
    previous: a,
    target: b,
  });
  const bad = {
    ...target,
    migrate: target.migrate.split('@')[0] + '@' + prev.runtime.split('@')[1],
  };
  assert.throws(() => validateApiForwardPair(prev, bad, canonicalRepository));
  assert.throws(() =>
    validateApiForwardPair(prev, { ...target, sourceSha: prev.sourceSha }, canonicalRepository),
  );
  assert.throws(() =>
    validateApiForwardPair(prev, { ...target, publishSha: '' }, canonicalRepository),
  );
  assert.deepEqual(
    validateApiForwardDigests(
      { runtime: prev.runtime, migrate: prev.migrate, sourceSha: prev.sourceSha },
      target,
      canonicalRepository,
    ),
    { previous: a, target: b },
  );
  assert.equal(
    validateApiHostCandidate(hostEnv(target, prev.runtime), canonicalRepository).previous,
    prev.runtime,
  );
});
test('candidate validation rejects premature or reverse transition and namespace-only digest reuse', () => {
  const a = pair(legacyRepository),
    b = pair(canonicalRepository, 7);
  assert.throws(() => validateApiForwardPair(a, b, legacyRepository));
  assert.throws(() => validateApiForwardPair(b, a, canonicalRepository));
  assert.throws(() => validateApiForwardPair(a, b, 'attacker/ovranto'));
  assert.throws(() => validateApiHostCandidate(hostEnv(a, b.runtime), canonicalRepository));
  assert.throws(() => validateApiHostCandidate(hostEnv(b, a.runtime), legacyRepository));
  assert.throws(() =>
    validateApiHostCandidate(
      hostEnv(b, b.runtime.replace(canonicalRepository, legacyRepository)),
      canonicalRepository,
    ),
  );
});
test('canonical candidate host shape and staging identity do not activate legacy-only paths', () => {
  const a = pair(legacyRepository),
    b = pair(canonicalRepository, 7);
  const env = hostEnv(b, a.runtime);
  assert.equal(validateApiHostCandidate(env, canonicalRepository).runtime, b.runtime);
  assert.throws(() => validateIdentity(env));
  assert.throws(() =>
    validateStagingRequest({
      ...env,
      GITHUB_REF: 'refs/heads/main',
      GITHUB_REPOSITORY: 'sauron9521/gym-platform',
      GITHUB_REPOSITORY_ID: '1455816474',
      CONFIRM_STAGING: 'RUN_EPHEMERAL_STAGING',
      GITHUB_RUN_ID: '123',
    }),
  );
  const upgrade = (prefix, p) => ({
    [prefix + '_RUNTIME_IMAGE']: p.runtime,
    [prefix + '_MIGRATE_IMAGE']: p.migrate,
    [prefix + '_SOURCE_SHA']: p.sourceSha,
    [prefix + '_PUBLISH_SHA']: p.publishSha,
  });
  assert.throws(() =>
    validateUpgradeRequest({
      ...upgrade('PREVIOUS', a),
      ...upgrade('TARGET', b),
      GITHUB_REF: 'refs/heads/main',
      GITHUB_REPOSITORY: 'sauron9521/gym-platform',
      GITHUB_REPOSITORY_ID: '1455816474',
      CONFIRM_UPGRADE: 'REHEARSE_SIGNED_UPGRADE_ROLLBACK',
      GITHUB_RUN_ID: '123',
    }),
  );
});
