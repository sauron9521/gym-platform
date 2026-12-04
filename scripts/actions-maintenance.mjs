import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const day = 24 * 60 * 60 * 1000;
const workflowIds = new Set([416593012, 418574699]);

export function eligibleBranch(run, repoId, protectedBranches, closedBranches) {
  return (
    run?.head_repository_id === repoId &&
    typeof run.head_branch === 'string' &&
    closedBranches.has(run.head_branch) &&
    !protectedBranches.has(run.head_branch)
  );
}

export function candidates({ artifacts, runs, repoId, protectedBranches, closedBranches, now }) {
  const old = (record, days) => Date.parse(record.created_at) < now - days * day;
  const eligible = (run) => eligibleBranch(run, repoId, protectedBranches, closedBranches);
  const oldestFirst = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at);
  return {
    artifacts: artifacts
      .filter((a) => a.name === 'api-coverage-report' && old(a, 7) && eligible(a.workflow_run))
      .sort(oldestFirst),
    runs: runs
      .filter(
        (r) =>
          r.status === 'completed' &&
          r.conclusion === 'cancelled' &&
          r.event === 'pull_request' &&
          workflowIds.has(r.workflow_id) &&
          old(r, 7) &&
          eligible({ ...r, head_repository_id: r.head_repository?.id }),
      )
      .sort(oldestFirst),
  };
}

function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('GITHUB_REPOSITORY required');
  const apply = process.argv.includes('--apply');
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.split('=')[1]) : 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Limit must be 1–100');

  const api = (endpoint, args = []) =>
    execFileSync('gh', ['api', 'repos/' + repo + (endpoint ? '/' + endpoint : ''), ...args], {
      encoding: 'utf8',
      maxBuffer: 128 * 1024 * 1024,
    });
  const get = (endpoint) => JSON.parse(api(endpoint));
  const pages = (endpoint, key) =>
    JSON.parse(api(endpoint, ['--paginate', '--slurp'])).flatMap((page) =>
      key ? page[key] : page,
    );

  const metadata = get('');
  const repoId = metadata.id;
  const protectedBranches = new Set([
    metadata.default_branch,
    ...pages('branches?per_page=100').map((b) => b.name),
    ...pages('pulls?state=open&per_page=100').map((p) => p.head.ref),
  ]);
  const closedBranches = new Set(
    pages('pulls?state=closed&per_page=100')
      .filter((p) => p.head.repo?.id === repoId)
      .map((p) => p.head.ref),
  );
  const now = Date.now();
  const cutoff = new Date(now - 7 * day).toISOString().slice(0, 10);
  const artifacts = pages('actions/artifacts?name=api-coverage-report&per_page=100', 'artifacts');
  const runs = [...workflowIds].flatMap((id) =>
    pages(
      'actions/workflows/' + id + '/runs?per_page=100&status=cancelled&created=%3C' + cutoff,
      'workflow_runs',
    ),
  );
  const selected = candidates({ artifacts, runs, repoId, protectedBranches, closedBranches, now });
  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry-run',
        artifacts: selected.artifacts.length,
        runs: selected.runs.length,
        limit,
      },
      null,
      2,
    ),
  );

  // Recheck branch existence and open PRs before deleting; fail closed on API errors.
  function stillClosed(branch) {
    const currentBranches = pages('branches?per_page=100');
    const open = pages('pulls?state=open&per_page=100');
    return (
      !currentBranches.some((b) => b.name === branch) && !open.some((p) => p.head.ref === branch)
    );
  }
  let deletedArtifacts = 0;
  let deletedRuns = 0;
  let freedBytes = 0;
  const checked = new Map();
  const safe = (branch) => {
    if (!checked.has(branch)) checked.set(branch, stillClosed(branch));
    return checked.get(branch);
  };
  for (const a of selected.artifacts.slice(0, limit)) {
    if (!apply) continue;
    if (!safe(a.workflow_run.head_branch)) continue;
    // Artifact IDs are immutable. Only exact coverage-report names are selected.
    api('actions/artifacts/' + a.id, ['--method', 'DELETE']);
    deletedArtifacts++;
    freedBytes += a.size_in_bytes;
  }
  for (const r of selected.runs.slice(0, limit)) {
    if (!apply) continue;
    if (!safe(r.head_branch)) continue;
    // Never remove a run that still contains any artifact (including evidence).
    if (get('actions/runs/' + r.id + '/artifacts?per_page=1').total_count !== 0) continue;
    api('actions/runs/' + r.id, ['--method', 'DELETE']);
    deletedRuns++;
  }
  console.log(JSON.stringify({ deletedArtifacts, deletedRuns, freedBytes }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
