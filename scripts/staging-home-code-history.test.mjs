import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  historyFingerprint,
  inspectCodeHistory,
  codeReviewFingerprint,
  assessCodeHistoryCandidate,
} from './staging-home-code-history.mjs';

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
const history = (...entries) =>
  structuredClone({
    schemaVersion: 1,
    purpose: 'home-staging-installer-version-audit',
    entries,
  });

test('history inspection binds current and previous record to independent digest without granting trust', () => {
  const h = history(base, candidate);
  const result = inspectCodeHistory(h, historyFingerprint(h));
  assert.deepEqual(result.current, candidate);
  assert.deepEqual(result.previous, base);
  assert.equal(result.revisionCount, 2);
  assert.equal(result.installedStateVerified, false);
  assert.equal(result.installationAuthorized, false);
  assert.equal(inspectCodeHistory(history(base), historyFingerprint(history(base))).previous, null);
  const reordered = {
    entries: h.entries.map((r) => Object.fromEntries(Object.entries(r).reverse())),
    purpose: h.purpose,
    schemaVersion: h.schemaVersion,
  };
  assert.equal(historyFingerprint(reordered), historyFingerprint(h));
});

test('rejects truncation or modification against independent digest', () => {
  const h = history(base, candidate);
  const anchor = historyFingerprint(h);
  assert.throws(() => inspectCodeHistory(history(base), anchor));
  h.entries[1].archiveBytes++;
  assert.throws(() => inspectCodeHistory(h, anchor));
});

test('rejects duplicate revisions, workflow attempts, invalid dates and unknown fields', () => {
  for (const changed of [
    { ...candidate, sourceSha: base.sourceSha },
    { ...candidate, recordedAt: base.recordedAt },
    { ...candidate, recordedAt: '2026-02-31T00:00:00.000Z' },
    { ...candidate, installationAuthorized: true },
    { ...candidate, evidence: base.evidence },
  ]) {
    const h = history(base, changed);
    assert.throws(() => inspectCodeHistory(h, historyFingerprint(h)));
  }
  const h = history(base, candidate, {
    ...candidate,
    sourceSha: 'c'.repeat(40),
    recordedAt: '2026-01-03T00:00:00.000Z',
  });
  assert.throws(() => inspectCodeHistory(h, historyFingerprint(h)));
});

test('candidate assessment binds exact review identity and never writes or authorizes', () => {
  const h = history(base);
  const anchor = historyFingerprint(h);
  const before = structuredClone(h);
  const result = assessCodeHistoryCandidate(h, anchor, candidate, review);
  assert.equal(result.auditConsistency, 'REVIEW_CANDIDATE');
  assert.equal(result.historyPersisted, false);
  assert.equal(result.installationAuthorized, false);
  assert.equal(result.deploymentAuthorized, false);
  assert.deepEqual(h, before);
  for (const changed of [
    { ...review, signatureVerified: false },
    { ...review, forwardLineageVerified: false },
    { ...review, archiveMatchesSource: false },
    { ...review, currentSourceSha: 'c'.repeat(40) },
    { ...review, archiveBytes: 201 },
    { ...review, runAttempt: 2 },
    { ...review, installationAuthorized: true },
  ]) {
    assert.throws(() => assessCodeHistoryCandidate(h, anchor, candidate, changed));
  }
  const next = history(base, candidate);
  assert.throws(() =>
    assessCodeHistoryCandidate(next, historyFingerprint(next), candidate, review),
  );
});
