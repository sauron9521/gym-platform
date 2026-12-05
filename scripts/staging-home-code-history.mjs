// Pure administrative audit model. No persistence, activation or recovery operation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;
const run = /^[1-9][0-9]{0,15}$/;
const exact = (value, keys) => assert.deepEqual(Object.keys(value).sort(), [...keys].sort());
const maxEntries = 1024;
const maxArchiveBytes = 32 * 1024 * 1024;

function match(value, pattern) {
  assert.equal(typeof value, 'string');
  assert.match(value, pattern);
}

function timestamp(value) {
  assert.equal(typeof value, 'string');
  const date = new Date(value);
  assert.ok(Number.isFinite(date.getTime()) && date.toISOString() === value);
  return date.getTime();
}

function validateRecord(record) {
  exact(record, ['sourceSha', 'archiveSha256', 'archiveBytes', 'recordedAt', 'evidence']);
  match(record.sourceSha, sha);
  match(record.archiveSha256, digest);
  assert.ok(
    Number.isSafeInteger(record.archiveBytes) &&
      record.archiveBytes > 0 &&
      record.archiveBytes <= maxArchiveBytes,
  );
  timestamp(record.recordedAt);
  assert.ok(record.evidence && typeof record.evidence === 'object');
  if (record.evidence.kind === 'manual-baseline') {
    exact(record.evidence, ['kind', 'reviewSha256']);
    match(record.evidence.reviewSha256, digest);
  } else {
    exact(record.evidence, ['kind', 'runId', 'runAttempt', 'reviewSha256']);
    assert.equal(record.evidence.kind, 'signed-package');
    match(record.evidence.runId, run);
    assert.ok(Number.isSafeInteger(record.evidence.runAttempt) && record.evidence.runAttempt > 0);
    match(record.evidence.reviewSha256, digest);
  }
}

// Canonical field order, independent of JSON input key order. This digest
// identifies an audit snapshot; it is not a signature or a trust anchor.
export function historyFingerprint(history) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        schemaVersion: history.schemaVersion,
        purpose: history.purpose,
        entries: history.entries.map((r) => ({
          sourceSha: r.sourceSha,
          archiveSha256: r.archiveSha256,
          archiveBytes: r.archiveBytes,
          recordedAt: r.recordedAt,
          evidence:
            r.evidence.kind === 'manual-baseline'
              ? { kind: r.evidence.kind, reviewSha256: r.evidence.reviewSha256 }
              : {
                  kind: r.evidence.kind,
                  runId: r.evidence.runId,
                  runAttempt: r.evidence.runAttempt,
                  reviewSha256: r.evidence.reviewSha256,
                },
        })),
      }),
    )
    .digest('hex');
}

export function inspectCodeHistory(history, expectedFingerprint) {
  exact(history, ['schemaVersion', 'purpose', 'entries']);
  assert.equal(history.schemaVersion, 1);
  assert.equal(history.purpose, 'home-staging-installer-version-audit');
  assert.ok(
    Array.isArray(history.entries) &&
      history.entries.length > 0 &&
      history.entries.length <= maxEntries,
  );
  const seen = new Set();
  const runs = new Set();
  let previousTime = -Infinity;
  for (const [index, record] of history.entries.entries()) {
    validateRecord(record);
    assert.equal(record.evidence.kind, index === 0 ? 'manual-baseline' : 'signed-package');
    const time = timestamp(record.recordedAt);
    assert.ok(time > previousTime);
    previousTime = time;
    assert.ok(!seen.has(record.sourceSha), 'Duplicate revision');
    seen.add(record.sourceSha);
    if (index > 0) {
      const identity = record.evidence.runId + ':' + record.evidence.runAttempt;
      assert.ok(!runs.has(identity), 'Duplicate workflow attempt');
      runs.add(identity);
    }
  }
  match(expectedFingerprint, digest);
  assert.equal(
    historyFingerprint(history),
    expectedFingerprint,
    'History differs from independent audit anchor',
  );
  return {
    current: structuredClone(history.entries.at(-1)),
    previous: history.entries.length > 1 ? structuredClone(history.entries.at(-2)) : null,
    revisionCount: history.entries.length,
    historySha256: expectedFingerprint,
    installedStateVerified: false,
    installationAuthorized: false,
    deploymentAuthorized: false,
  };
}

// Canonical projection of the independent package review evidence. No
// cryptographic authenticity is inferred from this fingerprint alone.
export function codeReviewFingerprint(review) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        currentSourceSha: review.currentSourceSha,
        targetSourceSha: review.targetSourceSha,
        sourceSha: review.sourceSha,
        archiveSha256: review.archiveSha256,
        archiveBytes: review.archiveBytes,
        runId: review.runId,
        runAttempt: review.runAttempt,
        signatureVerified: review.signatureVerified,
        contentVerified: review.contentVerified,
        forwardLineageVerified: review.forwardLineageVerified,
        archiveMatchesSource: review.archiveMatchesSource,
        installationAuthorized: review.installationAuthorized,
        deploymentAuthorized: review.deploymentAuthorized,
      }),
    )
    .digest('hex');
}

// Record assessment only. The caller must independently establish the actual
// installed revision, authenticate the history anchor and reverify the package.
// The supplied review is evidence to compare, not an authorization or signature.
export function assessCodeHistoryCandidate(history, expectedFingerprint, candidate, review) {
  const status = inspectCodeHistory(history, expectedFingerprint);
  validateRecord(candidate);
  assert.equal(candidate.evidence.kind, 'signed-package');
  assert.ok(timestamp(candidate.recordedAt) > timestamp(status.current.recordedAt));
  assert.ok(
    !history.entries.some((entry) => entry.sourceSha === candidate.sourceSha),
    'Revision already recorded',
  );
  assert.ok(
    !history.entries.some(
      (entry) =>
        entry.evidence.kind === 'signed-package' &&
        entry.evidence.runId === candidate.evidence.runId &&
        entry.evidence.runAttempt === candidate.evidence.runAttempt,
    ),
    'Workflow attempt already recorded',
  );
  assert.equal(review.currentSourceSha, status.current.sourceSha);
  assert.equal(review.targetSourceSha, candidate.sourceSha);
  assert.equal(review.sourceSha, candidate.sourceSha);
  assert.equal(review.archiveSha256, candidate.archiveSha256);
  assert.equal(review.archiveBytes, candidate.archiveBytes);
  assert.equal(review.runId, candidate.evidence.runId);
  assert.equal(review.runAttempt, candidate.evidence.runAttempt);
  assert.equal(codeReviewFingerprint(review), candidate.evidence.reviewSha256);
  for (const key of [
    'signatureVerified',
    'contentVerified',
    'forwardLineageVerified',
    'archiveMatchesSource',
  ]) {
    assert.equal(review[key], true);
  }
  assert.equal(review.installationAuthorized, false);
  assert.equal(review.deploymentAuthorized, false);
  return {
    currentSourceSha: status.current.sourceSha,
    candidateSourceSha: candidate.sourceSha,
    auditConsistency: 'REVIEW_CANDIDATE',
    installedStateVerified: false,
    historyPersisted: false,
    installationAuthorized: false,
    deploymentAuthorized: false,
  };
}
