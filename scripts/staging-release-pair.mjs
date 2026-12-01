// Verification-only preparation for a disposable two-release rehearsal.
// No CLI or deployment trigger; the future hosted runner owns authorization.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { artifactIdentity, canonicalRepository, legacyRepository } from './repository-identity.mjs';
import { components, publisher } from './full-stack-release.mjs';
import {
  verifySignedRelease,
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

function compare(previous, target) {
  return JSON.parse(
    execFileSync('gh', ['api', 'repos/' + repo + '/compare/' + previous + '...' + target], {
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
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
  const prefix = artifactIdentity(request.source.repository).fullStackPrefix;
  for (const c of components) {
    const [name, digest, ...rest] = images[c].split('@');
    assert.equal(name, prefix + c);
    assert.match(digest ?? '', /^sha256:[a-f0-9]{64}$/);
    assert.equal(rest.length, 0);
  }
  assert.equal(
    new Set(Object.values(images).map((ref) => ref.split('@')[1])).size,
    components.length,
  );
  return { sourceSha: verified.source.commit, images };
}

function distinctPair(previous, target) {
  // Changing a package path cannot disguise a reused digest. Component identities
  // and source revisions are distinct, so no digest may appear in both releases.
  const digests = [...Object.values(previous.images), ...Object.values(target.images)].map(
    (ref) => ref.split('@')[1],
  );
  assert.equal(new Set(digests).size, components.length * 2);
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
  compareCommits = compare,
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
