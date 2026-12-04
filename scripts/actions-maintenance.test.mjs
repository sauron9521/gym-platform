import assert from 'node:assert/strict';
import { test } from 'vitest';

import { candidates } from './actions-maintenance.mjs';

test('maintenance preserves live branches, release evidence, recent and non-cancelled runs', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  const created_at = '2026-11-20T12:00:00Z';
  const closed = { head_branch: 'closed', head_repository_id: 1 };
  const artifact = { id: 1, name: 'api-coverage-report', created_at, workflow_run: closed };
  const run = {
    id: 1,
    created_at,
    head_branch: 'closed',
    head_repository: { id: 1 },
    event: 'pull_request',
    workflow_id: 416593012,
    status: 'completed',
    conclusion: 'cancelled',
  };
  const selected = candidates({
    repoId: 1,
    now,
    protectedBranches: new Set(['main', 'live']),
    closedBranches: new Set(['closed', 'main', 'live']),
    artifacts: [
      artifact,
      { ...artifact, id: 2, name: 'release-evidence' },
      { ...artifact, id: 3, workflow_run: { ...closed, head_branch: 'main' } },
      { ...artifact, id: 4, workflow_run: { ...closed, head_branch: 'live' } },
      { ...artifact, id: 5, workflow_run: { ...closed, head_repository_id: 2 } },
      { ...artifact, id: 6, created_at: '2026-12-03T12:00:00Z' },
      { ...artifact, id: 7, workflow_run: null },
    ],
    runs: [
      run,
      { ...run, id: 2, conclusion: 'success' },
      { ...run, id: 3, event: 'push' },
      { ...run, id: 4, workflow_id: 123 },
      { ...run, id: 5, head_branch: 'main' },
      { ...run, id: 6, head_branch: 'live' },
      { ...run, id: 7, created_at: '2026-12-03T12:00:00Z' },
      { ...run, id: 8, head_repository: { id: 2 } },
    ],
  });
  assert.deepEqual(
    selected.artifacts.map((a) => a.id),
    [1],
  );
  assert.deepEqual(
    selected.runs.map((r) => r.id),
    [1],
  );
});
