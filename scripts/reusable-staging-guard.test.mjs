import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';
import { validateRehearsalCaller } from './reusable-staging-guard.mjs';
import { legacyRepository, repositoryId, canonicalRepository } from './repository-identity.mjs';

const sha = 'a'.repeat(40);
const base = {
  GITHUB_REPOSITORY: legacyRepository,
  GITHUB_REPOSITORY_ID: String(repositoryId),
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_SHA: sha,
  RUNNER_ENVIRONMENT: 'github-hosted',
  SOURCE_SHA: 'b'.repeat(40),
  RELEASE_RUN_ID: '123',
  PUBLISH_SHA: 'c'.repeat(40),
  PUBLISH_RUN_ID: '456',
};
const modes = [
  ['full-stack', 'staging-full-stack', 'RUN_SIGNED_FULL_STACK_REHEARSAL', ''],
  ['integrated', 'staging-integrated', '', 'RUN_SIGNED_INTEGRATED_REHEARSAL'],
];
test.each(modes)(
  'only the exact manual caller is accepted for %s',
  (mode, caller, staging, integrated) => {
    const env = {
      ...base,
      REHEARSAL_MODE: mode,
      GITHUB_WORKFLOW_REF:
        legacyRepository + '/.github/workflows/' + caller + '.yml@refs/heads/main',
      CONFIRM_STAGING: staging,
      CONFIRM_INTEGRATED: integrated,
    };
    assert.ok(validateRehearsalCaller(env, sha));
    for (const bad of [
      { GITHUB_REPOSITORY_ID: '1' },
      {
        GITHUB_REPOSITORY: canonicalRepository,
        GITHUB_WORKFLOW_REF: env.GITHUB_WORKFLOW_REF.replace(legacyRepository, canonicalRepository),
      },
      { GITHUB_ACTIONS: 'false' },
      { GITHUB_EVENT_NAME: 'pull_request' },
      { GITHUB_REF: 'refs/heads/feature' },
      { RUNNER_ENVIRONMENT: 'self-hosted' },
      { GITHUB_SHA: 'd'.repeat(40) },
      {
        GITHUB_WORKFLOW_REF:
          legacyRepository + '/.github/workflows/reusable-staging-rehearsal.yml@refs/heads/main',
      },
      { REHEARSAL_MODE: 'unknown' },
      { REHEARSAL_MODE: mode === 'integrated' ? 'full-stack' : 'integrated' },
      { CONFIRM_STAGING: 'NO_STAGING_RUN', CONFIRM_INTEGRATED: 'NO_INTEGRATED_RUN' },
      { SOURCE_SHA: 'main' },
      { PUBLISH_RUN_ID: '123' },
    ])
      assert.throws(() => validateRehearsalCaller({ ...env, ...bad }, sha));
  },
);
const read = (name) =>
  parse(readFileSync(new URL('../.github/workflows/' + name + '.yml', import.meta.url), 'utf8'));
test('both callers pass only explicit inputs to one read-only reusable job', () => {
  const permissions = { contents: 'read', actions: 'read', packages: 'read', attestations: 'read' };
  const reusable = read('reusable-staging-rehearsal');
  assert.deepEqual(Object.keys(reusable.on), ['workflow_call']);
  assert.equal(reusable.on.workflow_call.secrets, undefined);
  const job = reusable.jobs.rehearsal;
  assert.deepEqual(job.permissions, permissions);
  assert.equal(job['runs-on'], 'ubuntu-latest');
  assert.equal(job['timeout-minutes'], 45);
  assert.equal(job.environment, undefined);
  assert.equal(job.steps[0].with['persist-credentials'], false);
  assert.ok(job.steps[0].uses.endsWith('3d3c42e5aac5ba805825da76410c181273ba90b1'));
  const guard = job.steps.findIndex(
    (step) => step.run === 'node scripts/reusable-staging-guard.mjs',
  );
  const login = job.steps.findIndex((step) => step.run?.includes('docker login'));
  assert.ok(guard >= 0 && guard < login);
  assert.equal(job.steps[guard].if, undefined);
  assert.equal(job.steps[guard]['continue-on-error'], undefined);
  for (const [mode, caller] of modes) {
    const workflow = read(caller);
    assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
    const call = workflow.jobs.staging;
    assert.equal(call.uses, './.github/workflows/reusable-staging-rehearsal.yml');
    assert.equal(call.if, "github.ref == 'refs/heads/main'");
    assert.deepEqual(call.permissions, permissions);
    assert.equal(call.secrets, undefined);
    assert.equal(call.with.mode, mode);
    assert.equal(
      call.with.confirmation,
      '$' +
        '{{ inputs.' +
        (mode === 'integrated' ? 'confirm_integrated' : 'confirm_staging') +
        ' }}',
    );
    const step = job.steps.find((s) => s.if === "inputs.mode == '" + mode + "'");
    assert.ok(job.steps.indexOf(step) > login);
    assert.equal(
      step.run,
      'node scripts/' +
        (mode === 'integrated' ? 'staging-integrated-runner' : 'full-stack-signed-staging') +
        '.mjs',
    );
  }
  assert.equal(job.steps.at(-1).if, 'always()');
  assert.equal(job.steps.at(-1).run, 'docker logout ghcr.io');
});
