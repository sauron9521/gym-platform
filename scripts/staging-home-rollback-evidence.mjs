// Signed rollback evidence: hosted rehearsal producer and independent collector.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, lstatSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalRepository, repositoryId } from './repository-identity.mjs';
import { canonicalHostedPairRequests } from './staging-release-pair.mjs';
import {
  validateHomeReleaseRequest,
  validateHomeRollbackBinding,
  validateHomeRollbackRun,
} from './staging-home-release.mjs';
import {
  validateFullStackDigests,
  validateForwardDigestPair,
} from './full-stack-digest-identity.mjs';
import { verifyAttestation } from './artifact-attestation.mjs';
import { verifyArtifactRelease } from './full-stack-signed-staging.mjs';

export const rollbackWorkflow = '.github/workflows/staging-integrated-rollback.yml';
const filename = 'rollback-evidence.json';
const exact = (object, keys) => assert.deepEqual(Object.keys(object).sort(), [...keys].sort());

export function buildRollbackEvidence(env, pair) {
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(
    env.GITHUB_WORKFLOW_REF,
    canonicalRepository + '/' + rollbackWorkflow + '@refs/heads/main',
  );
  assert.equal(env.GITHUB_WORKFLOW_SHA, env.GITHUB_SHA);
  const requests = canonicalHostedPairRequests(env);
  const request = {
    project: 'ovranto-staging-home',
    confirmation: 'PREPARE_SIGNED_HOME_STAGING',
    ...requests,
    rollbackRunId: env.GITHUB_RUN_ID,
    rollbackWorkflowSha: env.GITHUB_SHA,
  };
  validateHomeReleaseRequest(request);
  assert.match(env.GITHUB_RUN_ATTEMPT, /^[1-9][0-9]*$/);
  const runAttempt = Number(env.GITHUB_RUN_ATTEMPT);
  assert.ok(Number.isSafeInteger(runAttempt));
  for (const key of ['previous', 'target']) {
    assert.equal(pair[key].sourceSha, requests[key].sourceSha);
    validateFullStackDigests(pair[key].images, requests[key].artifactRepository);
  }
  validateForwardDigestPair(pair.previous.images, pair.target.images);
  return {
    schemaVersion: 1,
    repository: canonicalRepository,
    repositoryId,
    outcome: 'DISPOSABLE_ROLLBACK_PASS',
    binding: {
      runId: request.rollbackRunId,
      runAttempt,
      workflowSha: request.rollbackWorkflowSha,
      ...requests,
    },
    images: { previous: pair.previous.images, target: pair.target.images },
  };
}

export function writeRollbackEvidence(env, pair) {
  const evidence = buildRollbackEvidence(env, pair);
  writeFileSync(filename, JSON.stringify(evidence) + '\n', { flag: 'wx', mode: 0o600 });
}

export function validateRollbackEvidence(evidence, run, request) {
  exact(evidence, ['schemaVersion', 'repository', 'repositoryId', 'outcome', 'binding', 'images']);
  assert.equal(evidence.schemaVersion, 1);
  assert.equal(evidence.repository, canonicalRepository);
  assert.equal(evidence.repositoryId, repositoryId);
  assert.equal(evidence.outcome, 'DISPOSABLE_ROLLBACK_PASS');
  validateHomeRollbackBinding(evidence.binding, run, request);
  exact(evidence.images, ['previous', 'target']);
  for (const key of ['previous', 'target'])
    validateFullStackDigests(evidence.images[key], request[key].artifactRepository);
  validateForwardDigestPair(evidence.images.previous, evidence.images.target);
  return evidence;
}

export function collectSignedRollbackEvidence(run, request, execute) {
  validateHomeRollbackRun(run, request);
  const directory = mkdtempSync(join(tmpdir(), 'home-rollback-evidence-'));
  try {
    execute('gh', [
      'run',
      'download',
      request.rollbackRunId,
      '--repo',
      canonicalRepository,
      '--name',
      'signed-rollback-evidence-' + request.rollbackRunId + '-' + run.run_attempt,
      '--dir',
      directory,
    ]);
    assert.deepEqual(readdirSync(directory), [filename]);
    const subject = join(directory, filename);
    const stat = lstatSync(subject);
    assert.ok(
      stat.isFile() &&
        !stat.isSymbolicLink() &&
        stat.nlink === 1 &&
        stat.size > 0 &&
        stat.size <= 16_384,
    );
    // The certificate binds the actual source repository ID, workflow SHA,
    // run and attempt. Never infer success from arbitrary artifact content.
    verifyAttestation(
      execute,
      directory,
      canonicalRepository,
      canonicalRepository,
      subject,
      rollbackWorkflow,
      request.rollbackWorkflowSha,
      request.rollbackRunId,
      'https://slsa.dev/provenance/v1',
      { workflows: [rollbackWorkflow], expectedAttempt: run.run_attempt },
    );
    return validateRollbackEvidence(JSON.parse(readFileSync(subject, 'utf8')), run, request);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// Plugs into installHomeCandidate's verifyRelease adapter. The caller must
// provide an independently trusted command environment; no live CLI here.
export function homeReleaseEvidenceAdapter(request, execute, onVerifiedEvidence = () => {}) {
  validateHomeReleaseRequest(request);
  assert.equal(typeof execute, 'function');
  let evidence;
  return {
    execute,
    async collectRollbackBinding(run) {
      evidence = collectSignedRollbackEvidence(run, request, execute);
      onVerifiedEvidence(evidence);
      return evidence.binding;
    },
    async verify(release) {
      assert.ok(evidence, 'Missing signed rollback evidence');
      const key = release.sourceSha === request.previous.sourceSha ? 'previous' : 'target';
      assert.deepEqual(release, request[key]);
      const verified = await verifyArtifactRelease(release, execute);
      const refs = Object.fromEntries(
        Object.entries(verified.receipt.images).map(([component, value]) => [component, value.ref]),
      );
      assert.deepEqual(
        refs,
        evidence.images[key],
        'Signed rollback image set differs from verified release',
      );
      return verified;
    },
  };
}
