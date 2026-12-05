import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';
import { selectFromGitHubEnvironment } from './ci-select.mjs';

const read = (name) =>
  parse(readFileSync(new URL('../.github/workflows/' + name + '.yml', import.meta.url), 'utf8'));

test('PR supersession cannot cancel distinct main commit or manual evidence', () => {
  for (const [name, prefix] of [
    ['ci', 'ci'],
    ['web-integration', 'web-integration'],
  ]) {
    const workflow = read(name);
    assert.deepEqual(Object.keys(workflow.on).sort(), [
      'pull_request',
      'push',
      'workflow_dispatch',
    ]);
    assert.deepEqual(workflow.on.push.branches, ['main']);
    assert.deepEqual(workflow.on.pull_request.branches, ['main']);
    assert.equal(
      workflow.concurrency.group,
      prefix +
        '-$' +
        '{{ github.event_name }}-$' +
        "{{ github.event_name == 'pull_request' && github.event.pull_request.number || github.event_name == 'push' && github.sha || github.run_id }}",
    );
    assert.equal(
      workflow.concurrency['cancel-in-progress'],
      '$' + "{{ github.event_name == 'pull_request' }}",
    );
    const select = workflow.jobs.changes.steps.find((step) => step.id === 'select');
    assert.equal(select.env.CI_FORCE_ALL, '$' + "{{ github.event_name != 'pull_request' }}");
    assert.equal(selectFromGitHubEnvironment({ CI_FORCE_ALL: 'true' }).full, true);
  }
});

test('scheduled diagnostics are bounded, read-only and not release eligibility proof', () => {
  const audit = read('dependency-audit');
  const report = read('ci-performance-report');
  const compat = read('scheduled-compatibility');
  assert.deepEqual(audit.on.schedule, [{ cron: '17 4 * * *' }]);
  assert.deepEqual(report.on.schedule, [{ cron: '37 5 * * 1' }]);
  assert.deepEqual(compat.on.schedule, [{ cron: '47 3 * * 0' }]);
  for (const workflow of [audit, report, compat]) {
    assert.deepEqual(Object.keys(workflow.on).sort(), ['schedule', 'workflow_dispatch']);
    assert.equal(workflow.permissions.contents, 'read');
    assert.ok(Object.values(workflow.permissions).every((value) => value === 'read'));
    assert.equal(workflow.concurrency['cancel-in-progress'], false);
    for (const job of Object.values(workflow.jobs)) {
      assert.equal(job['runs-on'], 'ubuntu-latest');
      assert.ok(job['timeout-minutes'] <= 15);
      assert.equal(job.environment, undefined);
      assert.ok(job.steps.every((step) => !step.uses?.startsWith('./.github/workflows/')));
    }
  }
  const job = compat.jobs['redis-upgrade'];
  assert.equal(job.if, "github.ref == 'refs/heads/main'");
  assert.equal(job.steps[0].with['persist-credentials'], false);
  assert.match(job.steps[0].uses, /^actions\/checkout@[a-f0-9]{40}$/);
  assert.match(job.steps[1].run, /RUNNER_ENVIRONMENT.*github-hosted/);
  assert.match(job.steps[1].run, /git rev-parse HEAD/);
  assert.match(job.steps[1].run, /DOCKER_HOST/);
  assert.match(job.steps[2].run, /docker pull redis:7-alpine/);
  assert.match(job.steps[2].run, /docker pull redis:8-alpine/);
  assert.equal(job.steps[3].run, 'bash scripts/test-redis-upgrade.sh');
  assert.equal(job.steps[3]['continue-on-error'], undefined);
  const ci = read('ci');
  const redis = ci.jobs['quality-workspaces'].steps.find((step) => step.run === job.steps[3].run);
  assert.equal(
    redis.if,
    "github.event_name == 'pull_request' && needs.changes.outputs.redis == 'true'",
  );
});

test('protected check names and manual release evidence contract remain distinct', () => {
  const ci = read('ci');
  assert.equal(ci.jobs.quality.name, 'Quality / Node 24');
  assert.equal(ci.jobs['api-e2e'].name, 'API e2e / PostgreSQL 17');
  assert.equal(read('web-integration').jobs['browser-api'].name, 'Web / Real API and PostgreSQL');
  for (const name of [
    'release-artifacts',
    'release-full-stack',
    'publish-ghcr',
    'publish-full-stack-ghcr',
  ]) {
    const workflow = read(name);
    assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
    const steps = Object.values(workflow.jobs).flatMap((job) => job.steps ?? []);
    assert.ok(steps.some((step) => step.run?.includes('bash scripts/require-release-ci.sh')));
  }
  const gate = readFileSync(new URL('./require-release-ci.sh', import.meta.url), 'utf8');
  assert.equal((gate.match(/&branch=main&event=push/g) || []).length, 2);
  assert.match(gate, /--manual-release/);
  assert.doesNotMatch(gate, /scheduled-compatibility|ci-performance-report|dependency-audit/);
});
