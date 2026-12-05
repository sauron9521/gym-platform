// Verification-only preparation for a disposable two-release rehearsal.
// No CLI or deployment trigger; the future hosted runner owns authorization.
import assert from 'node:assert/strict';
import {
  assertRepositoryContext,
  assertRepositoryName,
  canonicalRepository,
  legacyRepository,
} from './repository-identity.mjs';
import { components, publisher } from './full-stack-release.mjs';
import {
  validateFullStackDigests,
  validateForwardDigestPair,
} from './full-stack-digest-identity.mjs';
import {
  verifySignedRelease,
  verifyArtifactRelease,
  executeSignedStagingCommand,
  validateRequest,
  validateArtifactRequest,
} from './full-stack-signed-staging.mjs';

const repo = legacyRepository;

export function pairRequests(env) {
  assert.equal(env.GITHUB_REPOSITORY, repo);
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.CONFIRM_ROLLBACK_REHEARSAL, 'REHEARSE_SIGNED_FULL_STACK_ROLLBACK');
  const request = (prefix) => ({
    GITHUB_REPOSITORY: repo,
    GITHUB_REF: env.GITHUB_REF,
    CONFIRM_STAGING: 'RUN_SIGNED_FULL_STACK_REHEARSAL',
    SOURCE_SHA: env[prefix + '_SOURCE_SHA'],
    RELEASE_RUN_ID: env[prefix + '_RELEASE_RUN_ID'],
    PUBLISH_SHA: env[prefix + '_PUBLISH_SHA'],
    PUBLISH_RUN_ID: env[prefix + '_PUBLISH_RUN_ID'],
  });
  const previous = request('PREVIOUS');
  const target = request('TARGET');
  validateRequest(previous);
  validateRequest(target);
  assert.notEqual(previous.SOURCE_SHA, target.SOURCE_SHA);
  assert.equal(
    new Set([
      previous.RELEASE_RUN_ID,
      previous.PUBLISH_RUN_ID,
      target.RELEASE_RUN_ID,
      target.PUBLISH_RUN_ID,
    ]).size,
    4,
  );
  return { previous, target };
}

export function validateForwardLineage(comparison, previousSha, targetSha) {
  assert.equal(comparison.status, 'ahead');
  assert.equal(comparison.base_commit?.sha, previousSha);
  assert.equal(comparison.merge_base_commit?.sha, previousSha);
  assert.equal(comparison.behind_by, 0);
  assert.ok(Number.isSafeInteger(comparison.ahead_by) && comparison.ahead_by > 0);
  // The comparison endpoint is requested with the exact target SHA; its
  // commits array may be paginated/truncated, so do not infer the tip from it.
  assert.notEqual(previousSha, targetSha);
}

// Project only the ancestry fields before stdout reaches the Node process.
// Large release intervals may contain megabytes of commit and file patches.
export function compareReleaseLineage(
  previous,
  target,
  repository = repo,
  execute = executeSignedStagingCommand,
) {
  assertRepositoryName(repository);
  assert.match(previous, /^[a-f0-9]{40}$/);
  assert.match(target, /^[a-f0-9]{40}$/);
  assert.notEqual(previous, target);
  return JSON.parse(
    execute('gh', [
      'api',
      'repos/' + repository + '/compare/' + previous + '...' + target,
      '--jq',
      '{status, base_commit: {sha: .base_commit.sha}, merge_base_commit: {sha: .merge_base_commit.sha}, ahead_by, behind_by}',
    ]),
  );
}

function artifactRequest(env) {
  return {
    currentRepository: env.GITHUB_REPOSITORY,
    artifactRepository: env.GITHUB_REPOSITORY,
    sourceSha: env.SOURCE_SHA,
    releaseRunId: env.RELEASE_RUN_ID,
    publishSha: env.PUBLISH_SHA,
    publishRun: env.PUBLISH_RUN_ID,
  };
}

// Candidate pair validation is separate from hosted rehearsal authorization.
export function validateArtifactPairRequests(previous, target) {
  const a = validateArtifactRequest(previous);
  const b = validateArtifactRequest(target);
  assert.equal(a.currentRepository, b.currentRepository);
  assert.notEqual(a.source.commit, b.source.commit);
  assert.equal(new Set([a.source.runId, a.publishRun, b.source.runId, b.publishRun]).size, 4);
  assert.ok(
    a.source.repository !== canonicalRepository || b.source.repository === canonicalRepository,
    'Reverse artifact-era upgrade is not permitted',
  );
  return { previous: a, target: b };
}

function releaseIdentity(verified, request) {
  assert.deepEqual(verified.source, request.source);
  assert.deepEqual(verified.receipt.source, request.source);
  assert.deepEqual(verified.receipt.publication, {
    commit: request.publishSha,
    runId: request.publishRun,
    workflow: publisher,
    ref: 'refs/heads/main',
  });
  assert.deepEqual(Object.keys(verified.receipt.images).sort(), [...components].sort());
  const images = Object.fromEntries(components.map((c) => [c, verified.receipt.images[c].ref]));
  validateFullStackDigests(images, request.source.repository);
  return { sourceSha: verified.source.commit, images };
}

function distinctPair(previous, target) {
  validateForwardDigestPair(previous.images, target.images);
  return { previous, target };
}

// Pure candidate contract: inputs must come from independently verified releases.
// This function cannot verify signatures, inspect a database or approve rollback.
export function validateVerifiedArtifactPair(requests, comparison, verified) {
  const pair = validateArtifactPairRequests(requests.previous, requests.target);
  validateForwardLineage(comparison, pair.previous.source.commit, pair.target.source.commit);
  return distinctPair(
    releaseIdentity(verified.previous, pair.previous),
    releaseIdentity(verified.target, pair.target),
  );
}

export async function verifyReleasePair(
  env,
  verify = verifySignedRelease,
  compareCommits = compareReleaseLineage,
) {
  const request = pairRequests(env);
  const pair = validateArtifactPairRequests(
    artifactRequest(request.previous),
    artifactRequest(request.target),
  );
  validateForwardLineage(
    await compareCommits(request.previous.SOURCE_SHA, request.target.SOURCE_SHA),
    request.previous.SOURCE_SHA,
    request.target.SOURCE_SHA,
  );
  const previous = releaseIdentity(await verify(request.previous), pair.previous);
  const target = releaseIdentity(await verify(request.target), pair.target);
  return distinctPair(previous, target);
}

export function canonicalHostedPairRequests(env) {
  const currentRepository = assertRepositoryContext(env);
  assert.equal(currentRepository, canonicalRepository);
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  const previousEra = {
    REHEARSE_CROSS_ERA_FULL_STACK_ROLLBACK: legacyRepository,
    REHEARSE_CANONICAL_FULL_STACK_ROLLBACK: canonicalRepository,
  };
  assert.ok(Object.hasOwn(previousEra, env.CONFIRM_ROLLBACK_REHEARSAL));

  const request = (prefix, artifactRepository) => ({
    currentRepository,
    artifactRepository,
    sourceSha: env[prefix + '_SOURCE_SHA'],
    releaseRunId: env[prefix + '_RELEASE_RUN_ID'],
    publishSha: env[prefix + '_PUBLISH_SHA'],
    publishRun: env[prefix + '_PUBLISH_RUN_ID'],
  });
  const previous = request('PREVIOUS', previousEra[env.CONFIRM_ROLLBACK_REHEARSAL]);
  const target = request('TARGET', canonicalRepository);
  validateArtifactPairRequests(previous, target);
  return { previous, target };
}

// Historical cross-era entrypoint remains explicitly restricted.
export function crossEraPairRequests(env) {
  assert.equal(env.CONFIRM_ROLLBACK_REHEARSAL, 'REHEARSE_CROSS_ERA_FULL_STACK_ROLLBACK');
  return canonicalHostedPairRequests(env);
}

export async function verifyCanonicalHostedReleasePair(
  env,
  execute = executeSignedStagingCommand,
  compareCommits = compareReleaseLineage,
) {
  const requests = canonicalHostedPairRequests(env);
  const comparison = await compareCommits(
    requests.previous.sourceSha,
    requests.target.sourceSha,
    requests.target.currentRepository,
  );
  validateForwardLineage(comparison, requests.previous.sourceSha, requests.target.sourceSha);
  const previous = await verifyArtifactRelease(requests.previous, execute);
  const target = await verifyArtifactRelease(requests.target, execute);
  return validateVerifiedArtifactPair(requests, comparison, { previous, target });
}

export async function verifyCrossEraReleasePair(env, execute, compareCommits) {
  crossEraPairRequests(env);
  return verifyCanonicalHostedReleasePair(env, execute, compareCommits);
}
