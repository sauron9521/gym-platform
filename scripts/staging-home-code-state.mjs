// Pure incident classification over independently collected audit evidence.
// No host access, state writes, recovery commands or authorization.
import assert from 'node:assert/strict';
import { inspectCodeHistory, assessCodeHistoryCandidate } from './staging-home-code-history.mjs';

const exact = (value, keys) => assert.deepEqual(Object.keys(value).sort(), [...keys].sort());
const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;

function match(value, pattern) {
  assert.equal(typeof value, 'string');
  assert.match(value, pattern);
}

export function classifyCodeUpdateState(snapshot, expectedHistoryFingerprint) {
  exact(snapshot, ['history', 'observation', 'pending']);
  const history = inspectCodeHistory(snapshot.history, expectedHistoryFingerprint);
  const { observation, pending } = snapshot;
  // Observations are supplied by an independent reviewer, not collected or
  // authenticated here. Unknown or absent evidence is never interpreted as clean.
  exact(observation, ['kind', 'sourceSha', 'archiveSha256']);
  assert.ok(['matched', 'absent', 'unknown'].includes(observation.kind));
  if (observation.kind === 'matched') {
    match(observation.sourceSha, sha);
    match(observation.archiveSha256, digest);
  } else {
    assert.equal(observation.sourceSha, null);
    assert.equal(observation.archiveSha256, null);
  }

  const matches = (record) =>
    observation.kind === 'matched' &&
    observation.sourceSha === record.sourceSha &&
    observation.archiveSha256 === record.archiveSha256;

  let status;
  let candidateSourceSha = null;
  if (pending === null) {
    status = matches(history.current)
      ? 'AUDIT_OBSERVATION_CONSISTENT'
      : 'INDEPENDENT_REVIEW_REQUIRED';
  } else {
    exact(pending, ['historySha256', 'candidate', 'review']);
    assert.equal(pending.historySha256, expectedHistoryFingerprint);
    const result = assessCodeHistoryCandidate(
      snapshot.history,
      expectedHistoryFingerprint,
      pending.candidate,
      pending.review,
    );
    candidateSourceSha = result.candidateSourceSha;
    if (matches(history.current)) status = 'PENDING_BASE_OBSERVED';
    else if (matches(pending.candidate)) status = 'PENDING_CANDIDATE_OBSERVED';
    else status = 'PENDING_STATE_UNCERTAIN';
  }
  return {
    status,
    recordedSourceSha: history.current.sourceSha,
    candidateSourceSha,
    historySha256: history.historySha256,
    independentReviewRequired: true,
    installedStateVerified: false,
    historyPersisted: false,
    installationAuthorized: false,
    recoveryAuthorized: false,
    deploymentAuthorized: false,
  };
}
