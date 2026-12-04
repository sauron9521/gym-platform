import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  assertRepositoryName,
  assertRepository,
  matchesRepository,
} from './repository-identity.mjs';

const workflows = [
  { file: 'ci.yml', id: 416593012, name: 'CI' },
  { file: 'web-integration.yml', id: 418574699, name: 'Web Integration' },
];
const events = ['pull_request', 'push'];

function seconds(start, end) {
  const value = (Date.parse(end) - Date.parse(start)) / 1000;
  assert.ok(Number.isFinite(value) && value >= 0, 'Invalid timing interval');
  return value;
}

function distribution(values) {
  assert.ok(values.length > 0, 'No timing samples');
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return {
    p50: ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2,
    p95: ordered[Math.ceil(ordered.length * 0.95) - 1],
  };
}

export function summarizeRuns(samples) {
  assert.ok(samples.length > 0, 'No successful runs');
  const elapsed = [];
  const runner = [];
  const jobs = new Map();
  let skipped = 0;
  for (const { run, jobList } of samples) {
    assert.equal(run.status, 'completed');
    assert.equal(run.conclusion, 'success');
    const active = jobList.filter((job) => job.conclusion === 'success');
    assert.ok(active.length > 0, 'No successful jobs in completed run');
    skipped += jobList.filter((job) => job.conclusion === 'skipped').length;
    assert.ok(
      jobList.every((job) => ['success', 'skipped'].includes(job.conclusion)),
      'Unexpected job result',
    );
    const last = Math.max(...active.map((job) => Date.parse(job.completed_at)));
    elapsed.push(seconds(run.run_started_at, new Date(last).toISOString()));
    let total = 0;
    for (const job of active) {
      const duration = seconds(job.started_at, job.completed_at);
      total += duration;
      if (!jobs.has(job.name)) jobs.set(job.name, []);
      jobs.get(job.name).push(duration);
    }
    runner.push(total);
  }
  return {
    sampleCount: samples.length,
    runIds: samples.map(({ run }) => run.id),
    elapsedSeconds: distribution(elapsed),
    successfulJobSeconds: distribution(runner),
    skippedJobs: skipped,
    jobs: [...jobs]
      .map(([name, times]) => ({ name, count: times.length, ...distribution(times) }))
      .sort((a, b) => b.p50 - a.p50 || a.name.localeCompare(b.name)),
  };
}

function main() {
  const repo = assertRepositoryName(process.env.GITHUB_REPOSITORY);
  const count = Number(process.argv[2] ?? 8);
  assert.ok(Number.isInteger(count) && count >= 1 && count <= 20, 'Sample count must be 1–20');
  const get = (path) =>
    JSON.parse(
      execFileSync('gh', ['api', 'repos/' + repo + (path ? '/' + path : '')], {
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      }),
    );
  assertRepository(get(''), repo);
  const report = [];
  for (const workflow of workflows) {
    for (const event of events) {
      const response = get(
        'actions/workflows/' +
          workflow.file +
          '/runs?status=success&event=' +
          event +
          '&per_page=' +
          count +
          (event === 'push' ? '&branch=main' : ''),
      );
      const samples = response.workflow_runs.map((run) => {
        assert.ok(matchesRepository(run.repository, repo), 'Untrusted run repository');
        assert.equal(run.workflow_id, workflow.id);
        assert.equal(run.event, event);
        if (event === 'push') assert.equal(run.head_branch, 'main');
        assert.ok(Number.isSafeInteger(run.id) && run.id > 0);
        assert.ok(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
        const result = get(
          'actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100',
        );
        assert.equal(result.total_count, result.jobs.length, 'Incomplete jobs page');
        return { run, jobList: result.jobs };
      });
      report.push({ workflow: workflow.name, event, ...summarizeRuns(samples) });
    }
  }
  console.log(
    JSON.stringify({ repository: repo, generatedAt: new Date().toISOString(), report }, null, 2),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
