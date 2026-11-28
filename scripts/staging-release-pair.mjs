// Verification-only preparation for a disposable two-release rehearsal.
// No CLI or deployment trigger; the future hosted runner owns authorization.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { components } from './full-stack-release.mjs';
import { verifySignedRelease, validateRequest } from './full-stack-signed-staging.mjs';

const repo = 'sauron9521/gym-platform';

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

function releaseIdentity(verified, request) {
  assert.equal(verified.source.repository, repo);
  assert.equal(verified.source.commit, request.SOURCE_SHA);
  assert.equal(verified.source.runId, request.RELEASE_RUN_ID);
  assert.equal(verified.receipt.publication.commit, request.PUBLISH_SHA);
  assert.equal(verified.receipt.publication.runId, request.PUBLISH_RUN_ID);
  assert.deepEqual(Object.keys(verified.receipt.images).sort(), [...components].sort());
  const images = Object.fromEntries(components.map((c) => [c, verified.receipt.images[c].ref]));
  for (const c of components)
    assert.match(
      images[c],
      new RegExp('^ghcr\\.io/sauron9521/gym-platform-full-stack-' + c + '@sha256:[a-f0-9]{64}$'),
    );
  assert.equal(
    new Set(Object.values(images).map((ref) => ref.split('@')[1])).size,
    components.length,
  );
  return { sourceSha: verified.source.commit, images };
}

export async function verifyReleasePair(
  env,
  verify = verifySignedRelease,
  compareCommits = compare,
) {
  const request = pairRequests(env);
  validateForwardLineage(
    await compareCommits(request.previous.SOURCE_SHA, request.target.SOURCE_SHA),
    request.previous.SOURCE_SHA,
    request.target.SOURCE_SHA,
  );
  const previous = releaseIdentity(await verify(request.previous), request.previous);
  const target = releaseIdentity(await verify(request.target), request.target);
  for (const c of components) assert.notEqual(previous.images[c], target.images[c]);
  return { previous, target };
}
