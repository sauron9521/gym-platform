import assert from 'node:assert/strict';
import { test } from 'vitest';
import { historyFingerprint, codeReviewFingerprint } from './staging-home-code-history.mjs';
import { classifyCodeUpdateState } from './staging-home-code-state.mjs';

const base = {
  sourceSha: 'a'.repeat(40),
  archiveSha256: '1'.repeat(64),
  archiveBytes: 100,
  recordedAt: '2026-01-01T00:00:00.000Z',
  evidence: { kind: 'manual-baseline', reviewSha256: '2'.repeat(64) },
};
const review = {
  currentSourceSha: base.sourceSha,
  targetSourceSha: 'b'.repeat(40),
  sourceSha: 'b'.repeat(40),
  archiveSha256: '3'.repeat(64),
  archiveBytes: 200,
  runId: '123',
  runAttempt: 1,
  signatureVerified: true,
  contentVerified: true,
  forwardLineageVerified: true,
  archiveMatchesSource: true,
  installationAuthorized: false,
  deploymentAuthorized: false,
};
const candidate = {
  sourceSha: review.sourceSha,
  archiveSha256: review.archiveSha256,
  archiveBytes: review.archiveBytes,
  recordedAt: '2026-01-02T00:00:00.000Z',
  evidence: {
    kind: 'signed-package',
    runId: review.runId,
    runAttempt: review.runAttempt,
    reviewSha256: codeReviewFingerprint(review),
  },
};
const history = {
  schemaVersion: 1,
  purpose: 'home-staging-installer-version-audit',
  entries: [base],
};
const anchor = historyFingerprint(history);
const pending = { historySha256: anchor, candidate, review };
const observed = (record) => ({
  kind: 'matched',
  sourceSha: record.sourceSha,
  archiveSha256: record.archiveSha256,
});
const unknown = { kind: 'unknown', sourceSha: null, archiveSha256: null };
const absent = { kind: 'absent', sourceSha: null, archiveSha256: null };

test('classifies observations with no pending review conservatively', () => {
  for (const [observation, expected] of [
    [observed(base), 'AUDIT_OBSERVATION_CONSISTENT'],
    [observed(candidate), 'INDEPENDENT_REVIEW_REQUIRED'],
    [unknown, 'INDEPENDENT_REVIEW_REQUIRED'],
    [absent, 'INDEPENDENT_REVIEW_REQUIRED'],
  ]) {
    const result = classifyCodeUpdateState({ history, observation, pending: null }, anchor);
    assert.equal(result.status, expected);
    assert.equal(result.installedStateVerified, false);
    assert.equal(result.independentReviewRequired, true);
  }
});

test('distinguishes pending base, candidate and uncertain observations without choosing recovery', () => {
  for (const [observation, expected] of [
    [observed(base), 'PENDING_BASE_OBSERVED'],
    [observed(candidate), 'PENDING_CANDIDATE_OBSERVED'],
    [unknown, 'PENDING_STATE_UNCERTAIN'],
    [absent, 'PENDING_STATE_UNCERTAIN'],
    [{ ...observed(candidate), archiveSha256: '0'.repeat(64) }, 'PENDING_STATE_UNCERTAIN'],
  ]) {
    const snapshot = structuredClone({ history, observation, pending });
    const before = structuredClone(snapshot);
    const result = classifyCodeUpdateState(snapshot, anchor);
    assert.equal(result.status, expected);
    assert.equal(result.candidateSourceSha, candidate.sourceSha);
    for (const key of [
      'installedStateVerified',
      'historyPersisted',
      'installationAuthorized',
      'recoveryAuthorized',
      'deploymentAuthorized',
    ]) {
      assert.equal(result[key], false);
    }
    assert.deepEqual(snapshot, before);
  }
});

test('rejects stale anchors and inconsistent review evidence', () => {
  assert.throws(() =>
    classifyCodeUpdateState({ history, observation: observed(base), pending }, '0'.repeat(64)),
  );
  assert.throws(() =>
    classifyCodeUpdateState(
      {
        history,
        observation: observed(base),
        pending: { ...pending, historySha256: '0'.repeat(64) },
      },
      anchor,
    ),
  );
  assert.throws(() =>
    classifyCodeUpdateState(
      {
        history,
        observation: observed(base),
        pending: { ...pending, review: { ...review, runAttempt: 2 } },
      },
      anchor,
    ),
  );
  const changed = { ...history, entries: [base, candidate] };
  assert.throws(() =>
    classifyCodeUpdateState(
      {
        history: changed,
        observation: observed(candidate),
        pending,
      },
      historyFingerprint(changed),
    ),
  );
});

test('rejects malformed observations and unsolicited authorization fields', () => {
  for (const observation of [
    { ...unknown, sourceSha: base.sourceSha },
    { ...observed(base), archiveSha256: 'invalid' },
    { ...observed(base), installationAuthorized: true },
    { kind: 'clean', sourceSha: null, archiveSha256: null },
  ])
    assert.throws(() => classifyCodeUpdateState({ history, observation, pending }, anchor));
});
