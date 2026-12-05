import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';
import { summarizeTurboRuns, snapshotLimit } from './ci-turbo-diagnostics.mjs';

const task = (name, status = 'MISS', cache = true) => ({
  taskId: '@ovranto/example#' + name,
  command: 'private command must not appear',
  hash: 'a'.repeat(16),
  cache: { status },
  resolvedTaskDefinition: { cache },
  environmentVariables: { secret: 'private value' },
});
const summary = (name, tasks = [task(name)]) => ({
  execution: { command: 'turbo run ' + name, startTime: 100, endTime: 200, exitCode: 0 },
  tasks,
  user: 'private user',
});
const fixture = () => [
  summary('lint', [task('lint', 'HIT')]),
  summary('typecheck'),
  summary('test', [task('test', 'MISS', false)]),
  summary('build', [task('build'), { taskId: 'graph only', command: '' }]),
];

test('task diagnostics distinguish actual cache hit, miss and intentional test bypass', () => {
  const report = summarizeTurboRuns(fixture());
  assert.equal(report.misses, 2);
  assert.deepEqual(
    report.runs.map((r) => r.tasks.map((t) => t.outcome)),
    [['hit'], ['miss'], ['bypass'], ['miss']],
  );
  assert.ok(report.runs.every((r) => r.elapsedMs === 100));
  assert.doesNotMatch(JSON.stringify(report), /private|environmentVariables/);
  assert.equal(snapshotLimit, 536870912);
});

test('malformed, duplicate or failed summaries cannot authorize a save', () => {
  for (const modify of [
    (r) => r.pop(),
    (r) => r.push(r[0]),
    (r) => {
      r[1].execution.exitCode = 1;
    },
    (r) => {
      r[1].tasks[0].cache.status = 'unknown';
    },
    (r) => {
      r[1].tasks[0].hash = 'invalid';
    },
    (r) => {
      r[1].tasks[0].taskId = 'unexpected';
    },
  ]) {
    const data = fixture();
    modify(data);
    assert.throws(() => summarizeTurboRuns(data));
  }
  assert.equal(
    summarizeTurboRuns(fixture().filter((r) => !r.execution.command.endsWith('test'))).misses,
    2,
  );
});

test('CI records summaries without removing tasks and only main pushes may seed bounded snapshots', () => {
  const w = parse(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
  const steps = w.jobs['quality-workspaces'].steps;
  const full = steps.find(
    (s) => s.name === 'Full workspace regression for main and cross-cutting changes',
  );
  assert.equal(full.run.match(/--summarize/g).length, 4);
  const affected = steps.find(
    (s) => s.name === 'Lint, typecheck, test and build affected workspaces',
  );
  assert.equal(affected.run.match(/--summarize/g).length, 4);
  const diagnostic = steps.find((s) => s.id === 'turbo-diagnostics');
  assert.equal(diagnostic['continue-on-error'], true);
  assert.equal(diagnostic.run, 'node scripts/ci-turbo-diagnostics.mjs');
  const save = steps.find((s) => s.name === 'Save turbo build cache snapshot');
  assert.match(save.if, /github.event_name == 'push'/);
  assert.match(save.if, /github.ref == 'refs\/heads\/main'/);
  assert.match(save.if, /steps.turbo-diagnostics.outputs.save == 'true'/);
  assert.ok(steps.indexOf(diagnostic) < steps.indexOf(save));
  assert.equal(save.with.path.trim(), '.turbo/cache');
  assert.ok(!steps.some((s) => s.with?.path?.includes('.turbo/runs')));
});
