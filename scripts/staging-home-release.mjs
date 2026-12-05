// HST04 verification and deployment-plan candidate. No CLI or runtime activation.
import assert from 'node:assert/strict';
import { canonicalRepository, assertRepository } from './repository-identity.mjs';
import { validateArtifactRequest, verifyArtifactRelease } from './full-stack-signed-staging.mjs';
import {
  compareReleaseLineage,
  validateForwardLineage,
  validateArtifactPairRequests,
  validateVerifiedArtifactPair,
} from './staging-release-pair.mjs';

const workflow = '.github/workflows/staging-integrated-rollback.yml';
const project = 'ovranto-staging-home';
const requestKeys = [
  'currentRepository',
  'artifactRepository',
  'sourceSha',
  'releaseRunId',
  'publishSha',
  'publishRun',
];
const exact = (value, keys) => assert.deepEqual(Object.keys(value).sort(), [...keys].sort());

export function validateHomeReleaseRequest(request) {
  exact(request, [
    'project',
    'confirmation',
    'previous',
    'target',
    'rollbackRunId',
    'rollbackWorkflowSha',
  ]);
  assert.equal(request.project, project);
  assert.equal(request.confirmation, 'PREPARE_SIGNED_HOME_STAGING');
  for (const release of [request.previous, request.target]) {
    exact(release, requestKeys);
    assert.equal(release.currentRepository, canonicalRepository);
    validateArtifactRequest(release);
  }
  assert.equal(request.target.artifactRepository, canonicalRepository);
  validateArtifactPairRequests(request.previous, request.target);
  assert.match(request.rollbackRunId, /^[1-9][0-9]{0,15}$/);
  assert.equal(typeof request.rollbackRunId, 'string');
  assert.match(request.rollbackWorkflowSha, /^[a-f0-9]{40}$/);
  assert.equal(typeof request.rollbackWorkflowSha, 'string');
  assert.ok(
    ![
      request.previous.releaseRunId,
      request.previous.publishRun,
      request.target.releaseRunId,
      request.target.publishRun,
    ].includes(request.rollbackRunId),
  );
}

export function validateHomeRollbackRun(run, request) {
  validateHomeReleaseRequest(request);
  assertRepository(run.repository, canonicalRepository);
  assert.equal(String(run.id), request.rollbackRunId);
  assert.equal(run.head_sha, request.rollbackWorkflowSha);
  assert.equal(run.head_branch, 'main');
  assert.equal(run.event, 'workflow_dispatch');
  assert.equal(run.path, workflow);
  assert.equal(run.status, 'completed');
  assert.equal(run.conclusion, 'success');
  assert.ok(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
}

// A successful workflow run is NOT evidence of its exact dispatch inputs.
// The independent evidence collector is deliberately not implemented here.
// Its output must be obtained from the exact run attempt, not from the request
// or an arbitrary local JSON file. This pure binding check alone is not trust.
export function validateHomeRollbackBinding(binding, run, request) {
  validateHomeRollbackRun(run, request);
  exact(binding, ['runId', 'runAttempt', 'workflowSha', 'previous', 'target']);
  assert.equal(binding.runId, request.rollbackRunId);
  assert.equal(binding.runAttempt, run.run_attempt);
  assert.equal(binding.workflowSha, request.rollbackWorkflowSha);
  assert.deepEqual(binding.previous, request.previous);
  assert.deepEqual(binding.target, request.target);
}

const steps = Object.freeze([
  'validate-root-owned-host-and-private-inputs',
  'validate-effective-compose-and-existing-project-identity',
  'verify-backup-and-recovery-evidence',
  'pull-pinned-dependency-images',
  'start-only-authenticated-dependencies',
  'run-explicit-forward-migration-once',
  'start-api-and-check-readiness-and-smtps',
  'start-web-services-and-check-rewrites',
  'record-verified-release-and-health',
]);

// No default live adapter or activation entrypoint. Tests inject all external
// operations. The existing artifact verifier is reused, not reimplemented.
export async function prepareHomeRelease(
  request,
  { execute, collectRollbackBinding, verify = verifyArtifactRelease } = {},
  onStage = () => {},
) {
  validateHomeReleaseRequest(request);
  assert.equal(typeof execute, 'function');
  assert.equal(typeof collectRollbackBinding, 'function');
  assert.equal(typeof verify, 'function');
  onStage('verify-rollback-run');
  const run = JSON.parse(
    execute('gh', [
      'api',
      'repos/' + canonicalRepository + '/actions/runs/' + request.rollbackRunId,
    ]),
  );
  validateHomeRollbackRun(run, request);
  onStage('verify-rollback-binding');
  const binding = await collectRollbackBinding(run);
  validateHomeRollbackBinding(binding, run, request);
  onStage('verify-release-lineage');
  const comparison = compareReleaseLineage(
    request.previous.sourceSha,
    request.target.sourceSha,
    canonicalRepository,
    execute,
  );
  validateForwardLineage(comparison, request.previous.sourceSha, request.target.sourceSha);
  onStage('verify-previous-release');
  const previous = await verify(request.previous, execute);
  onStage('verify-target-release');
  const target = await verify(request.target, execute);
  onStage('verify-release-pair');
  const pair = validateVerifiedArtifactPair(
    { previous: request.previous, target: request.target },
    comparison,
    { previous, target },
  );
  return {
    project,
    pair,
    rollback: {
      runId: request.rollbackRunId,
      runAttempt: run.run_attempt,
      workflowSha: request.rollbackWorkflowSha,
    },
    steps: [...steps],
    deploymentAuthorized: false,
    automaticRollback: false,
    automaticRestore: false,
  };
}
