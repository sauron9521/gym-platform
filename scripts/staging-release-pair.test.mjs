import assert from 'node:assert/strict';
import { test } from 'vitest';
import { components, identity, publisher } from './full-stack-release.mjs';
import {
  compareReleaseLineage,
  validateForwardLineage,
  pairRequests,
  verifyReleasePair,
  validateVerifiedArtifactPair,
  canonicalHostedPairRequests,
  crossEraPairRequests,
} from './staging-release-pair.mjs';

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
      source: identity(request.GITHUB_REPOSITORY, request.SOURCE_SHA, request.RELEASE_RUN_ID),
      receipt: {
        source: identity(request.GITHUB_REPOSITORY, request.SOURCE_SHA, request.RELEASE_RUN_ID),
        publication: {
          commit: request.PUBLISH_SHA,
          runId: request.PUBLISH_RUN_ID,
          workflow: publisher,
          ref: 'refs/heads/main',
        },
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

const legacy = 'sauron9521/gym-platform';
const canonical = 'sauron9521/ovranto';
function candidate(previousEra, targetEra, currentRepository = canonical) {
  const make = (era, prefix, previous) => {
    const request = {
      currentRepository,
      artifactRepository: era,
      sourceSha: env[prefix + '_SOURCE_SHA'],
      releaseRunId: env[prefix + '_RELEASE_RUN_ID'],
      publishSha: env[prefix + '_PUBLISH_SHA'],
      publishRun: env[prefix + '_PUBLISH_RUN_ID'],
    };
    const source = identity(era, request.sourceSha, request.releaseRunId);
    const verified = {
      source,
      receipt: {
        source: structuredClone(source),
        publication: {
          commit: request.publishSha,
          runId: request.publishRun,
          workflow: publisher,
          ref: 'refs/heads/main',
        },
        images: Object.fromEntries(
          components.map((c, i) => [
            c,
            {
              ref:
                'ghcr.io/' +
                era +
                '-full-stack-' +
                c +
                '@sha256:' +
                (i + (previous ? 1 : 7)).toString(16).repeat(64),
            },
          ]),
        ),
      },
    };
    return { request, verified };
  };
  const previous = make(previousEra, 'PREVIOUS', true);
  const target = make(targetEra, 'TARGET', false);
  const requests = { previous: previous.request, target: target.request };
  const comparison = {
    status: 'ahead',
    base_commit: { sha: previous.request.sourceSha },
    merge_base_commit: { sha: previous.request.sourceSha },
    ahead_by: 1,
    behind_by: 0,
  };
  const verified = { previous: previous.verified, target: target.verified };
  return {
    requests,
    comparison,
    verified,
    validate: () => validateVerifiedArtifactPair(requests, comparison, verified),
  };
}

test.each([
  [legacy, legacy, legacy],
  [legacy, legacy, canonical],
  [legacy, canonical, canonical],
  [canonical, canonical, canonical],
])(
  'candidate pair binds both exact artifact eras (%s -> %s) to verified refs under %s',
  (a, b, current) => {
    const f = candidate(a, b, current);
    const result = f.validate();
    for (const c of components) {
      assert.ok(
        result.previous.images[c].startsWith('ghcr.io/' + a + '-full-stack-' + c + '@sha256:'),
      );
      assert.ok(
        result.target.images[c].startsWith('ghcr.io/' + b + '-full-stack-' + c + '@sha256:'),
      );
    }
  },
);

test('candidate pair rejects reverse naming transition and premature canonical artifacts', () => {
  assert.throws(candidate(canonical, legacy).validate);
  assert.throws(candidate(legacy, canonical, legacy).validate);
  assert.throws(() => pairRequests({ ...env, GITHUB_REPOSITORY: canonical }));
});

test('candidate pair rejects namespace-only digest reuse, mixed receipt, wrong lineage or requested identity', () => {
  for (const mutate of [
    (f) => {
      f.verified.target.receipt.images.runtime.ref =
        f.verified.target.receipt.images.runtime.ref.split('@')[0] +
        '@' +
        f.verified.previous.receipt.images.runtime.ref.split('@')[1];
    },
    (f) => {
      f.verified.target.receipt.images.admin.ref =
        f.verified.target.receipt.images.admin.ref.replace(canonical, legacy);
    },
    (f) => {
      f.verified.target.receipt.images.admin.ref += '@sha256:' + 'a'.repeat(64);
    },
    (f) => {
      f.verified.target.receipt.source.repository = legacy;
    },
    (f) => {
      f.verified.target.receipt.publication.workflow = '.github/workflows/publish-ghcr.yml';
    },
    (f) => {
      f.comparison.status = 'diverged';
    },
    (f) => {
      f.requests.target.publishRun = f.requests.previous.publishRun;
    },
    (f) => {
      f.requests.target.currentRepository = legacy;
    },
  ]) {
    const f = candidate(legacy, canonical);
    mutate(f);
    assert.throws(f.validate);
  }
});

test('comparison projects only bounded ancestry metadata from the exact repository and SHA pair', () => {
  const f = fixture();
  const result = compareReleaseLineage(
    env.PREVIOUS_SOURCE_SHA,
    env.TARGET_SOURCE_SHA,
    canonical,
    (command, args) => {
      assert.equal(command, 'gh');
      assert.deepEqual(args, [
        'api',
        'repos/' +
          canonical +
          '/compare/' +
          env.PREVIOUS_SOURCE_SHA +
          '...' +
          env.TARGET_SOURCE_SHA,
        '--jq',
        '{status, base_commit: {sha: .base_commit.sha}, merge_base_commit: {sha: .merge_base_commit.sha}, ahead_by, behind_by}',
      ]);
      return JSON.stringify({ ...f.comparison, ahead_by: 125 });
    },
  );
  validateForwardLineage(result, env.PREVIOUS_SOURCE_SHA, env.TARGET_SOURCE_SHA);
  assert.equal(result.ahead_by, 125);
});

test('comparison rejects invalid repository or SHA before executing gh', () => {
  let called = false;
  const execute = () => {
    called = true;
    throw new Error('unexpected gh');
  };
  for (const [a, b, repository] of [
    ['main', env.TARGET_SOURCE_SHA, canonical],
    [env.PREVIOUS_SOURCE_SHA, 'latest', canonical],
    [env.PREVIOUS_SOURCE_SHA, env.PREVIOUS_SOURCE_SHA, canonical],
    [env.PREVIOUS_SOURCE_SHA, env.TARGET_SOURCE_SHA, 'other/repo'],
  ])
    assert.throws(() => compareReleaseLineage(a, b, repository, execute), {
      name: 'AssertionError',
    });
  assert.equal(called, false);
});

test('explicit hosted mode selects exact previous era without inference or fallback', () => {
  const input = {
    ...env,
    GITHUB_REPOSITORY: canonical,
    GITHUB_REPOSITORY_ID: '1455816474',
    CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_CANONICAL_FULL_STACK_ROLLBACK',
  };
  assert.deepEqual(canonicalHostedPairRequests(input), candidate(canonical, canonical).requests);
  assert.throws(() => crossEraPairRequests(input));
  const legacyMode = {
    ...input,
    CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_CROSS_ERA_FULL_STACK_ROLLBACK',
  };
  assert.deepEqual(canonicalHostedPairRequests(legacyMode), candidate(legacy, canonical).requests);
  for (const invalid of [
    'NO_ROLLBACK_REHEARSAL',
    'REHEARSE_SIGNED_FULL_STACK_ROLLBACK',
    'constructor',
    '__proto__',
  ])
    assert.throws(() =>
      canonicalHostedPairRequests({ ...input, CONFIRM_ROLLBACK_REHEARSAL: invalid }),
    );
});
