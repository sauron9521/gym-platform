import assert from 'node:assert/strict';
import { appendFileSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const snapshotLimit = 512 * 1024 * 1024;
const tasks = new Set(['lint', 'typecheck', 'test', 'build']);

// Only emit allowlisted task identities, cache outcomes and timings.
// Raw Turbo summaries include environment/input metadata and stay local.
export function summarizeTurboRuns(summaries) {
  assert.ok(summaries.length >= 3 && summaries.length <= 4, 'Expected three or four Turbo runs');
  const seen = new Set();
  const rows = [];
  let misses = 0;
  for (const summary of summaries) {
    const execution = summary.execution;
    assert.equal(execution.exitCode, 0);
    assert.ok(
      Number.isSafeInteger(execution.startTime) &&
        Number.isSafeInteger(execution.endTime) &&
        execution.endTime >= execution.startTime,
    );
    assert.ok(Array.isArray(summary.tasks) && summary.tasks.length <= 100);
    const task = /^turbo run (lint|typecheck|test|build)(?: |$)/.exec(execution.command)?.[1];
    assert.ok(tasks.has(task) && !seen.has(task), 'Unexpected or duplicate Turbo command');
    seen.add(task);
    const results = [];
    for (const t of summary.tasks) {
      if (!t.command) continue; // graph-only dependency nodes
      assert.match(t.taskId, /^@ovranto\/[a-z0-9-]+#(?:lint|typecheck|test|build)$/);
      assert.match(t.hash, /^[a-f0-9]{16}$/);
      assert.ok(typeof t.resolvedTaskDefinition.cache === 'boolean');
      assert.ok(['HIT', 'MISS'].includes(t.cache.status));
      const outcome = !t.resolvedTaskDefinition.cache
        ? 'bypass'
        : t.cache.status === 'HIT'
          ? 'hit'
          : 'miss';
      if (outcome === 'miss') misses++;
      results.push({ task: t.taskId, hash: t.hash, outcome });
    }
    rows.push({
      command: task,
      elapsedMs: execution.endTime - execution.startTime,
      tasks: results,
    });
  }
  assert.ok(['lint', 'typecheck', 'build'].every((task) => seen.has(task)));
  return { runs: rows, misses };
}

function cacheBytes(directory) {
  const stat = lstatSync(directory);
  assert.ok(stat.isDirectory() && !stat.isSymbolicLink());
  let bytes = 0;
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    const entry = lstatSync(path);
    assert.ok(entry.isFile() || entry.isDirectory(), 'Unexpected cache entry');
    bytes += entry.isDirectory() ? cacheBytes(path) : entry.size;
    if (bytes > snapshotLimit) break;
  }
  return bytes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = '.turbo/runs';
  const files = readdirSync(dir).filter((name) => /^[a-zA-Z0-9]+\.json$/.test(name));
  assert.ok(files.length >= 3 && files.length <= 4);
  const summaries = files.map((name) => {
    const path = join(dir, name);
    const info = lstatSync(path);
    assert.ok(info.isFile() && info.size <= 16 * 1024 * 1024);
    return JSON.parse(readFileSync(path, 'utf8'));
  });
  const result = summarizeTurboRuns(summaries);
  const bytes = cacheBytes('.turbo/cache');
  const save = result.misses > 0 && bytes > 0 && bytes <= snapshotLimit;
  const report = { ...result, cacheBytes: bytes, save };
  console.log('CI_TURBO_DIAGNOSTICS ' + JSON.stringify(report));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'save=' + save + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      '## Turbo task cache outcomes\n\n| Command | Elapsed (ms) | Hits | Misses | Bypass |\n| --- | ---: | ---: | ---: | ---: |\n' +
        result.runs
          .map(
            (r) =>
              '| ' +
              [
                r.command,
                r.elapsedMs,
                ...['hit', 'miss', 'bypass'].map(
                  (outcome) => r.tasks.filter((t) => t.outcome === outcome).length,
                ),
              ].join(' | ') +
              ' |',
          )
          .join('\n') +
        '\n\nSnapshot bytes: ' +
        bytes +
        '; eligible: ' +
        save +
        '\n',
    );
  }
}
