import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';

const workflow = (file) =>
  parse(readFileSync(new URL('../.github/workflows/' + file, import.meta.url), 'utf8'));

test('fixture browser lint and typecheck run exactly once without skipping either browser shard', () => {
  const { jobs } = workflow('ci.yml');
  const suite = jobs['web-browser-e2e'];
  assert.deepEqual(suite.strategy.matrix.shard, [1, 2]);
  assert.equal(suite.strategy['fail-fast'], false);
  const preflight = suite.steps.find((step) => step.name === 'Fast Web lint and typecheck gate');
  assert.equal(preflight.if, 'matrix.shard == 1');
  assert.equal(preflight['continue-on-error'], undefined);
  assert.match(preflight.run, /pnpm --filter @ovranto\/athlete lint/);
  assert.match(preflight.run, /pnpm --filter @ovranto\/athlete typecheck/);
  const browser = suite.steps.find(
    (step) => step.name === 'Browser tests against a loopback fixture HTTP API',
  );
  assert.equal(browser.if, undefined);
  assert.ok(browser.run.includes('--shard=${{ matrix.shard }}/2'));
  assert.ok(jobs.quality.needs.includes('web-browser-e2e'));
  assert.match(jobs.quality.steps[0].run, /test "\$WEB_E2E_RESULT" = success/);
});

test('real API inventory runs once while all four shards keep independent database and browser setup', () => {
  const { jobs } = workflow('web-integration.yml');
  const suite = jobs['browser-api-suite'];
  assert.deepEqual(suite.strategy.matrix.shard, [1, 2, 3, 4]);
  assert.equal(suite.strategy['fail-fast'], false);
  const preflight = suite.steps.find(
    (step) => step.name === 'Verify all specs are assigned to exactly one CI shard',
  );
  assert.equal(preflight.if, 'matrix.shard == 1');
  assert.equal(preflight['continue-on-error'], undefined);
  assert.match(preflight.run, /real-api-e2e-shards\.test\.mjs/);
  for (const step of [
    'pnpm --filter ovranto --filter @ovranto/api... --filter @ovranto/athlete... --filter @ovranto/trainer... install --frozen-lockfile',
    'pnpm --filter @ovranto/api db:generate',
    'pnpm --filter @ovranto/api db:migrate:deploy',
    'pnpm --filter @ovranto/api db:seed',
    'pnpm --filter @ovranto/api build',
    'pnpm --filter @ovranto/athlete test:e2e:integration',
  ]) {
    const actual = suite.steps.find((candidate) => candidate.run === step);
    assert.ok(actual, step);
    assert.equal(actual.if, undefined, step);
  }
  assert.equal(
    suite.steps.find((step) => step.name === 'Guard disposable database before migrations').if,
    undefined,
  );
  assert.ok(jobs['browser-api'].needs.includes('browser-api-suite'));
  assert.match(jobs['browser-api'].steps[0].run, /test "\$SUITE_RESULT" = success/);
});
