import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { canonicalRepository, legacyRepository } from './repository-identity.mjs';
import { validateRecoveryReview, verifyHomeRecoveryReview } from './staging-home-recovery-gate.mjs';

const now = Date.parse('2026-12-02T05:00:00.000Z');
const iso = (offset) => new Date(now + offset).toISOString();
const request = {
  project: 'ovranto-staging-home',
  confirmation: 'PREPARE_SIGNED_HOME_STAGING',
  previous: {
    currentRepository: canonicalRepository,
    artifactRepository: legacyRepository,
    sourceSha: 'a'.repeat(40),
    releaseRunId: '11',
    publishSha: 'c'.repeat(40),
    publishRun: '12',
  },
  target: {
    currentRepository: canonicalRepository,
    artifactRepository: canonicalRepository,
    sourceSha: 'b'.repeat(40),
    releaseRunId: '21',
    publishSha: 'd'.repeat(40),
    publishRun: '22',
  },
  rollbackRunId: '31',
  rollbackWorkflowSha: 'e'.repeat(40),
};
function fixture() {
  const files = Object.fromEntries(
    ['postgres', 'redis', 'media'].map((name) => [
      name,
      Buffer.from('synthetic ' + name + ' report'),
    ]),
  );
  const review = {
    schemaVersion: 1,
    project: 'ovranto-staging-home',
    release: structuredClone(request),
    reviewedAt: iso(-60_000),
    drillStartedAt: iso(-7_200_000),
    drillCompletedAt: iso(-3_600_000),
    recoveryPointAt: iso(-7_800_000),
    review: 'OWNER_REVIEWED_INDEPENDENT_RESTORE',
    artifacts: Object.fromEntries(
      Object.entries(files).map(([name, bytes]) => [
        name,
        {
          sha256: createHash('sha256').update(bytes).digest('hex'),
          storage: 'INDEPENDENT_ENCRYPTED_OFF_HOST',
          result: 'ISOLATED_RESTORE_REVIEWED_PASS',
        },
      ]),
    ),
  };
  return { review, files };
}
test('accepts exact fresh reviewed evidence, not an automated proof or deployment GO', () => {
  const f = fixture();
  assert.deepEqual(validateRecoveryReview(f.review, request, f.files, now), {
    project: 'ovranto-staging-home',
    reviewedAt: f.review.reviewedAt,
    drillCompletedAt: f.review.drillCompletedAt,
    operatorReviewed: true,
    automatedRestoreProven: false,
    deploymentAuthorized: false,
  });
});
test('rejects stale reviews, future or inconsistent chronology, excessive RPO/RTO and another release', () => {
  for (const change of [
    (f) => {
      f.review.reviewedAt = iso(1);
    },
    (f) => {
      f.review.drillCompletedAt = iso(-8 * 86_400_000);
      f.review.drillStartedAt = iso(-8 * 86_400_000 - 1000);
      f.review.recoveryPointAt = f.review.drillStartedAt;
    },
    (f) => {
      f.review.recoveryPointAt = iso(-11_000_000);
    },
    (f) => {
      f.review.drillStartedAt = iso(-20_000_000);
      f.review.recoveryPointAt = f.review.drillStartedAt;
    },
    (f) => {
      f.review.recoveryPointAt = iso(-1);
    },
    (f) => {
      f.review.reviewedAt = '2026-12-01';
    },
    (f) => {
      f.review.release.target.sourceSha = 'f'.repeat(40);
    },
    (f) => {
      f.review.project = 'production';
    },
    (f) => {
      f.review.review = 'CI_PASS';
    },
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => validateRecoveryReview(f.review, request, f.files, now));
  }
});
test('rejects missing or altered reports, local storage, unreviewed restore and fabricated extra fields', () => {
  for (const change of [
    (f) => {
      delete f.files.redis;
    },
    (f) => {
      f.files.media = Buffer.from('changed');
    },
    (f) => {
      f.files.postgres = Buffer.alloc(0);
    },
    (f) => {
      f.review.artifacts.postgres.storage = 'LOCAL_SAME_DISK';
    },
    (f) => {
      f.review.artifacts.media.result = 'CI_FIXTURE_PASS';
    },
    (f) => {
      f.review.artifacts.redis.sha256 = '0'.repeat(64);
    },
    (f) => {
      f.review.automaticRestore = true;
    },
    (f) => {
      f.files.extra = Buffer.from('extra');
    },
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => validateRecoveryReview(f.review, request, f.files, now));
  }
});
test('privileged review reader fails closed on missing approval before reading any path', () => {
  const guard = vi.fn(() => {
    throw new Error('not approved');
  });
  const verifyPath = vi.fn();
  assert.throws(
    () =>
      verifyHomeRecoveryReview(request, {
        guard,
        verifyPath,
        privateDirectory: '/etc/ovranto/staging-home',
      }),
    /installation blocked/,
  );
  assert.equal(guard.mock.calls.length, 1);
  assert.equal(verifyPath.mock.calls.length, 0);
});
