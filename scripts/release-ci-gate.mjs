#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  assertLegacyReleaseRepository,
  assertRepositoryContext,
  assertRepositoryName,
  matchesRepository,
} from './repository-identity.mjs';

/**
 * Validate the exact-commit, main-branch, push-triggered CI workflow.
 * Caller fetches only /actions/workflows/ci.yml/runs from this repository.
 * A previous green run cannot mask a more recent failed rerun.
 */
export function requireGreenMainCi(payload, repository, sha) {
  assertLegacyReleaseRepository(repository);
  return verifyRepositoryMainCi(payload, repository, sha);
}

// Manual release execution during the naming cutover.
export function requireGreenManualReleaseCi(payload, repository, sha, env, webPayload) {
  assert.equal(assertRepositoryContext(env), repository, 'Release repository context mismatch');
  assert.equal(env.GITHUB_REF, 'refs/heads/main', 'Only main can execute releases');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch', 'Manual release dispatch required');
  const verifyWorkflow = (response, workflowId) => {
    if (
      !Array.isArray(response?.workflow_runs) ||
      response.total_count !== response.workflow_runs.length ||
      !response.workflow_runs.every((run) => run.workflow_id === workflowId)
    ) {
      throw new Error('Incomplete or unexpected release workflow evidence');
    }
    return verifyRepositoryMainCi(response, repository, sha);
  };
  const ci = verifyWorkflow(payload, 416593012);
  const web = verifyWorkflow(webPayload, 418574699);
  return { ...ci, webRunId: web.runId };
}

// Shared CI evidence check. Callers are responsible for execution authorization.
export function verifyRepositoryMainCi(payload, repository, sha) {
  assertRepositoryName(repository);
  if (!/^[a-f0-9]{40}$/.test(sha) || !Array.isArray(payload?.workflow_runs)) {
    throw new Error('Invalid release CI identity or workflow response');
  }

  const matching = payload.workflow_runs
    .filter(
      (run) =>
        run?.repository?.full_name === repository &&
        run.head_sha === sha &&
        run.head_branch === 'main' &&
        run.event === 'push' &&
        Number.isSafeInteger(run.id) &&
        run.id > 0,
    )
    .sort((a, b) => b.id - a.id);

  if (matching.length === 0) {
    throw new Error('No main push CI workflow found for the exact commit');
  }

  // Do not fall back to older green CI if a same-name newer run has a wrong ID.
  if (!matching.every((run) => matchesRepository(run.repository, repository))) {
    throw new Error('Untrusted GitHub CI repository identity');
  }
  const latest = matching[0];
  if (latest.status !== 'completed' || latest.conclusion !== 'success') {
    throw new Error('Most recent main CI workflow did not complete successfully');
  }

  return { runId: latest.id, sourceSha: sha, verified: true };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const [path, repository, sha, mode, webPath, ...extra] = process.argv.slice(2);
    if (
      !path ||
      !repository ||
      !sha ||
      extra.length ||
      (mode === '--manual-release' ? !webPath : Boolean(mode || webPath))
    ) {
      throw new Error(
        'Expected CI JSON path, repository, source SHA and (for manual release) Web Integration JSON path',
      );
    }
    const payload = JSON.parse(await readFile(path, 'utf8'));
    const result =
      mode === '--manual-release'
        ? requireGreenManualReleaseCi(
            payload,
            repository,
            sha,
            process.env,
            JSON.parse(await readFile(webPath, 'utf8')),
          )
        : requireGreenMainCi(payload, repository, sha);
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Invalid main CI verification');
    process.exitCode = 1;
  }
}
