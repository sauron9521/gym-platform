import assert from 'node:assert/strict';
import { test } from 'vitest';
import { summarizeRuns } from './ci-performance-report.mjs';

const at = (seconds) => new Date(Date.UTC(2026, 11, 4) + seconds * 1000).toISOString();
const sample = (id, duration) => ({
  run: { id, status: 'completed', conclusion: 'success', run_started_at: at(0) },
  jobList: [
    { name: 'A', conclusion: 'success', started_at: at(5), completed_at: at(duration) },
    { name: 'B', conclusion: 'success', started_at: at(10), completed_at: at(duration - 5) },
    { name: 'skipped', conclusion: 'skipped' },
  ],
});

test('reports wall time separately from overlapping successful job seconds and counts skips', () => {
  const result = summarizeRuns([sample(1, 60), sample(2, 100)]);
  assert.deepEqual(result.elapsedSeconds, { p50: 80, p95: 100 });
  assert.deepEqual(result.successfulJobSeconds, { p50: 140, p95: 180 });
  assert.equal(result.skippedJobs, 2);
  assert.deepEqual(result.runIds, [1, 2]);
  assert.equal(result.jobs[0].name, 'A');
  assert.equal(result.jobs[0].count, 2);
});

test('rejects missing or inconsistent samples rather than reporting zero latency', () => {
  assert.throws(() => summarizeRuns([]));
  const invalid = sample(3, 60);
  invalid.jobList[0].completed_at = at(0);
  assert.throws(() => summarizeRuns([invalid]));
  assert.throws(() => summarizeRuns([{ ...sample(4, 60), jobList: [] }]));
});
