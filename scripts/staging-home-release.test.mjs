import assert from 'node:assert/strict';
import { test } from 'vitest';
import { identity, components, publisher } from './full-stack-release.mjs';
import {
  artifactIdentity,
  canonicalRepository,
  legacyRepository,
  repositoryId,
} from './repository-identity.mjs';
import { prepareHomeRelease } from './staging-home-release.mjs';

function fixture() {
  const makeRequest = (artifactRepository, digit, id) => ({
    currentRepository: canonicalRepository,
    artifactRepository,
    sourceSha: digit.repeat(40),
    releaseRunId: String(id),
    publishSha: (id === 11 ? 'c' : 'd').repeat(40),
    publishRun: String(id + 1),
  });
  const request = {
    project: 'ovranto-staging-home',
    confirmation: 'PREPARE_SIGNED_HOME_STAGING',
    previous: makeRequest(legacyRepository, 'a', 11),
    target: makeRequest(canonicalRepository, 'b', 21),
    rollbackRunId: '31',
    rollbackWorkflowSha: 'e'.repeat(40),
  };
  const run = {
    id: 31,
    run_attempt: 2,
    head_sha: request.rollbackWorkflowSha,
    head_branch: 'main',
    event: 'workflow_dispatch',
    path: '.github/workflows/staging-integrated-rollback.yml',
    status: 'completed',
    conclusion: 'success',
    repository: { id: repositoryId, full_name: canonicalRepository },
  };
  const binding = {
    runId: request.rollbackRunId,
    runAttempt: run.run_attempt,
    workflowSha: request.rollbackWorkflowSha,
    previous: structuredClone(request.previous),
    target: structuredClone(request.target),
  };
  const comparison = {
    status: 'ahead',
    base_commit: { sha: request.previous.sourceSha },
    merge_base_commit: { sha: request.previous.sourceSha },
    ahead_by: 1,
    behind_by: 0,
  };
  const events = [];
  const adapters = {
    execute(command, args) {
      assert.equal(command, 'gh');
      assert.equal(args[0], 'api');
      if (args[1].includes('/actions/runs/')) {
        events.push('run');
        assert.equal(args[1], 'repos/' + canonicalRepository + '/actions/runs/31');
        return JSON.stringify(run);
      }
      events.push('lineage');
      assert.equal(
        args[1],
        'repos/' +
          canonicalRepository +
          '/compare/' +
          request.previous.sourceSha +
          '...' +
          request.target.sourceSha,
      );
      return JSON.stringify(comparison);
    },
    async collectRollbackBinding() {
      events.push('binding');
      return binding;
    },
    async verify(release) {
      const previous = release.sourceSha === request.previous.sourceSha;
      events.push(previous ? 'previous' : 'target');
      const source = identity(release.artifactRepository, release.sourceSha, release.releaseRunId);
      return {
        source,
        receipt: {
          source,
          publication: {
            commit: release.publishSha,
            runId: release.publishRun,
            workflow: publisher,
            ref: 'refs/heads/main',
          },
          images: Object.fromEntries(
            components.map((c, i) => [
              c,
              {
                ref:
                  artifactIdentity(release.artifactRepository).fullStackPrefix +
                  c +
                  '@sha256:' +
                  (i + (previous ? 1 : 7)).toString(16).repeat(64),
              },
            ]),
          ),
        },
      };
    },
  };
  return {
    request,
    run,
    binding,
    comparison,
    adapters,
    events,
    prepare: () => prepareHomeRelease(request, adapters),
  };
}

test('binds the exact successful rollback attempt and forward release pair before returning an inactive plan', async () => {
  const f = fixture();
  const result = await f.prepare();
  assert.deepEqual(f.events, ['run', 'binding', 'lineage', 'previous', 'target']);
  assert.equal(result.project, f.request.project);
  assert.equal(result.pair.target.sourceSha, f.request.target.sourceSha);
  assert.equal(result.rollback.runAttempt, 2);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.automaticRollback, false);
  assert.equal(result.automaticRestore, false);
  assert.deepEqual(result.steps.slice(4, 8), [
    'start-only-authenticated-dependencies',
    'run-explicit-forward-migration-once',
    'start-api-and-check-readiness-and-smtps',
    'start-web-services-and-check-rewrites',
  ]);
});

test('invalid project, authorization or release identities fail before any call', async () => {
  for (const mutate of [
    (f) => {
      f.request.project = 'production';
    },
    (f) => {
      f.request.confirmation = 'NO';
    },
    (f) => {
      f.request.target.sourceSha = 'latest';
    },
    (f) => {
      f.request.target.artifactRepository = legacyRepository;
    },
    (f) => {
      f.request.rollbackRunId = f.request.target.publishRun;
    },
    (f) => {
      f.request.previous.releaseRunId = f.request.target.releaseRunId;
    },
  ]) {
    const f = fixture();
    mutate(f);
    await assert.rejects(f.prepare());
    assert.deepEqual(f.events, []);
  }
  const f = fixture();
  delete f.adapters.collectRollbackBinding;
  await assert.rejects(f.prepare());
  assert.deepEqual(f.events, []);
});

test('rejects failed, wrong workflow, branch, repository, attempt and SHA before verification', async () => {
  for (const mutate of [
    (r) => {
      r.conclusion = 'failure';
    },
    (r) => {
      r.status = 'in_progress';
    },
    (r) => {
      r.path = 'other.yml';
    },
    (r) => {
      r.event = 'push';
    },
    (r) => {
      r.head_branch = 'feature';
    },
    (r) => {
      r.head_sha = 'f'.repeat(40);
    },
    (r) => {
      r.repository.id = 1;
    },
    (r) => {
      r.run_attempt = 0;
    },
    (r) => {
      r.id = 32;
    },
  ]) {
    const f = fixture();
    mutate(f.run);
    await assert.rejects(f.prepare());
    assert.deepEqual(f.events, ['run']);
  }
});

test('a green run alone, mismatched inputs or a stale attempt cannot satisfy rollback binding', async () => {
  for (const mutate of [
    (f) => {
      f.binding.runAttempt = 1;
    },
    (f) => {
      f.binding.target.publishRun = '99';
    },
    (f) => {
      f.binding.previous.sourceSha = 'f'.repeat(40);
    },
    (f) => {
      f.binding.workflowSha = 'f'.repeat(40);
    },
    (f) => {
      f.adapters.collectRollbackBinding = async () => {
        f.events.push('binding');
        return null;
      };
    },
  ]) {
    const f = fixture();
    mutate(f);
    await assert.rejects(f.prepare());
    assert.deepEqual(f.events, ['run', 'binding']);
  }
});

test('lineage or signed image verification failure produces no plan and stops subsequent operations', async () => {
  const f = fixture();
  f.comparison.status = 'diverged';
  await assert.rejects(f.prepare());
  assert.deepEqual(f.events, ['run', 'binding', 'lineage']);
  for (const stage of ['previous', 'target']) {
    const g = fixture();
    const original = g.adapters.verify;
    g.adapters.verify = async (release) => {
      const result = await original(release);
      if (g.events.at(-1) === stage) throw new Error('synthetic verification failure');
      return result;
    };
    await assert.rejects(g.prepare());
    assert.equal(g.events.at(-1), stage);
  }
  const h = fixture();
  const original = h.adapters.verify;
  h.adapters.verify = async (release) => {
    const result = await original(release);
    if (h.events.at(-1) === 'target') result.receipt.images.admin.ref = 'latest';
    return result;
  };
  await assert.rejects(h.prepare());
});
