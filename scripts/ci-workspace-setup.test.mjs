import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';

const readWorkflow = (name) =>
  parse(readFileSync(new URL('../.github/workflows/' + name, import.meta.url), 'utf8'));

test('hosted workspace setup retains pinned toolchain, pnpm cache and frozen installs', () => {
  const action = parse(
    readFileSync(new URL('../.github/actions/setup-workspace/action.yml', import.meta.url), 'utf8'),
  );
  assert.equal(action.runs.using, 'composite');
  const [pnpm, node] = action.runs.steps;
  assert.match(pnpm.uses, /^pnpm\/action-setup@[a-f0-9]{40}$/);
  assert.match(node.uses, /^actions\/setup-node@[a-f0-9]{40}$/);
  assert.equal(node.with['node-version'], '24');
  assert.equal(node.with.cache, 'pnpm');
  assert.equal(node.with['package-manager-cache'], false);
  assert.equal(node.with['cache-dependency-path'], 'pnpm-lock.yaml');
  let consumers = 0;
  for (const name of ['ci.yml', 'web-integration.yml']) {
    for (const job of Object.values(readWorkflow(name).jobs)) {
      const steps = job.steps ?? [];
      const installs = steps.filter((step) =>
        /^pnpm (?:--filter [^ ]+ )*install --frozen-lockfile$/.test(step.run ?? ''),
      );
      if (!installs.length) continue;
      const setup = steps.findIndex((step) => step.uses === './.github/actions/setup-workspace');
      const checkout = steps.findIndex((step) => step.uses?.startsWith('actions/checkout@'));
      assert.ok(checkout >= 0 && setup > checkout, job.name);
      assert.equal(steps[checkout].with['persist-credentials'], false);
      assert.equal(steps[setup].if, undefined);
      for (const step of installs) {
        assert.ok(steps.indexOf(step) > setup, job.name);
        assert.ok(step.run.includes('--frozen-lockfile'), job.name);
      }
      assert.ok(!steps.some((step) => step.uses?.startsWith('pnpm/action-setup@')), job.name);
      consumers++;
    }
  }
  assert.equal(consumers, 11);
  const steps = readWorkflow('ci.yml').jobs['quality-workspaces'].steps;
  assert.match(
    steps.find((s) => s.uses === 'actions/cache/restore@v6').if,
    /runner.environment == 'github-hosted'/,
  );
  for (const name of ['ci.yml', 'web-integration.yml']) {
    const workflow = readWorkflow(name);
    for (const job of Object.values(workflow.jobs)) {
      assert.match(job['runs-on'], /^ubuntu-(latest|24\.04)$/);
    }
  }
  for (const step of steps) assert.doesNotMatch(step.run ?? '', /ci-local-cache/);
});
