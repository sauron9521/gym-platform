import assert from 'node:assert/strict';
import { test } from 'vitest';
import { components } from './full-stack-release.mjs';
import { pairRequests, verifyReleasePair } from './staging-release-pair.mjs';

const env = {
  GITHUB_REPOSITORY: 'sauron9521/gym-platform',
  GITHUB_REF: 'refs/heads/main',
  CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_SIGNED_FULL_STACK_ROLLBACK',
  PREVIOUS_SOURCE_SHA: 'a'.repeat(40),
  PREVIOUS_RELEASE_RUN_ID: '123',
  PREVIOUS_PUBLISH_SHA: 'c'.repeat(40),
  PREVIOUS_PUBLISH_RUN_ID: '456',
  TARGET_SOURCE_SHA: 'b'.repeat(40),
  TARGET_RELEASE_RUN_ID: '789',
  TARGET_PUBLISH_SHA: 'd'.repeat(40),
  TARGET_PUBLISH_RUN_ID: '987',
};

function fixture(failure) {
  const events = [];
  const comparison = {
    status: 'ahead',
    base_commit: { sha: env.PREVIOUS_SOURCE_SHA },
    merge_base_commit: { sha: env.PREVIOUS_SOURCE_SHA },
    ahead_by: 1,
    behind_by: 0,
  };
  const compare = async (previous, target) => {
    events.push('compare');
    assert.equal(previous, env.PREVIOUS_SOURCE_SHA);
    assert.equal(target, env.TARGET_SOURCE_SHA);
    if (failure === 'compare') throw new Error('Synthetic comparison unavailable');
    return comparison;
  };
  const verify = async (request) => {
    const previous = request.SOURCE_SHA === env.PREVIOUS_SOURCE_SHA;
    const stage = previous ? 'previous' : 'target';
    events.push(stage);
    assert.deepEqual(request, pairRequests(env)[stage]);
    if (failure === stage) throw new Error('Synthetic verification failure');
    const images = Object.fromEntries(
      components.map((c, i) => [
        c,
        {
          ref:
            'ghcr.io/sauron9521/gym-platform-full-stack-' +
            c +
            '@sha256:' +
            (i + (previous ? 1 : 7)).toString(16).repeat(64),
        },
      ]),
    );
    const result = {
      source: {
        repository: request.GITHUB_REPOSITORY,
        commit: request.SOURCE_SHA,
        runId: request.RELEASE_RUN_ID,
      },
      receipt: {
        publication: { commit: request.PUBLISH_SHA, runId: request.PUBLISH_RUN_ID },
        images,
      },
    };
    if (!previous && typeof failure === 'function') failure(result);
    return result;
  };
  return {
    events,
    comparison,
    run: (request = env) => verifyReleasePair(request, verify, compare),
  };
}

test('requires explicit approval and four distinct run identities before external calls', async () => {
  for (const change of [
    { GITHUB_REPOSITORY: 'other/repo' },
    { GITHUB_REF: 'refs/heads/feature' },
    { CONFIRM_ROLLBACK_REHEARSAL: 'NO' },
    { TARGET_SOURCE_SHA: env.PREVIOUS_SOURCE_SHA },
    { TARGET_RELEASE_RUN_ID: env.PREVIOUS_PUBLISH_RUN_ID },
    { TARGET_PUBLISH_RUN_ID: '0' },
    { PREVIOUS_SOURCE_SHA: 'latest' },
    { TARGET_PUBLISH_SHA: 'bad' },
  ]) {
    const f = fixture();
    await assert.rejects(f.run({ ...env, ...change }));
    assert.deepEqual(f.events, []);
  }
});
test('verifies forward ancestry before both exact signed releases', async () => {
  const f = fixture();
  const result = await f.run();
  assert.deepEqual(f.events, ['compare', 'previous', 'target']);
  assert.equal(result.previous.sourceSha, env.PREVIOUS_SOURCE_SHA);
  assert.equal(result.target.sourceSha, env.TARGET_SOURCE_SHA);
  assert.deepEqual(Object.keys(result.previous.images), components);
  assert.deepEqual(Object.keys(result.target.images), components);
  for (const c of components) assert.notEqual(result.previous.images[c], result.target.images[c]);
});
test('rejects reversed, divergent, identical or mismatched lineage', async () => {
  for (const change of [
    { status: 'behind' },
    { status: 'diverged' },
    { status: 'identical' },
    { merge_base_commit: { sha: env.TARGET_SOURCE_SHA } },
    { base_commit: { sha: 'e'.repeat(40) } },
    { ahead_by: 0 },
    { behind_by: 1 },
    { ahead_by: '1' },
  ]) {
    const f = fixture();
    Object.assign(f.comparison, change);
    await assert.rejects(f.run());
    assert.deepEqual(f.events, ['compare']);
  }
});
test.each(['compare', 'previous', 'target'])(
  'failure at %s returns no release pair',
  async (failure) => {
    const f = fixture(failure);
    await assert.rejects(f.run());
    const sequence = ['compare', 'previous', 'target'];
    assert.deepEqual(f.events, sequence.slice(0, sequence.indexOf(failure) + 1));
  },
);
test('rejects inconsistent verified result or reused image digest', async () => {
  for (const mutate of [
    (r) => {
      r.source.commit = env.PREVIOUS_SOURCE_SHA;
    },
    (r) => {
      r.source.runId = '123';
    },
    (r) => {
      r.source.repository = 'other/repo';
    },
    (r) => {
      r.receipt.publication.runId = '456';
    },
    (r) => {
      r.receipt.publication.commit = env.PREVIOUS_PUBLISH_SHA;
    },
    (r) => {
      delete r.receipt.images.admin;
    },
    (r) => {
      r.receipt.images.runtime.ref = 'latest';
    },
    (r) => {
      r.receipt.images.runtime.ref =
        r.receipt.images.runtime.ref.split('@')[0] + '@sha256:' + '1'.repeat(64);
    },
    (r) => {
      r.receipt.images.admin.ref =
        r.receipt.images.admin.ref.split('@')[0] + '@' + r.receipt.images.web.ref.split('@')[1];
    },
  ]) {
    const f = fixture(mutate);
    await assert.rejects(f.run());
    assert.deepEqual(f.events, ['compare', 'previous', 'target']);
  }
});
