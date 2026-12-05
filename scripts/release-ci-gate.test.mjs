import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'vitest';

import { requireGreenManualReleaseCi, requireGreenMainCi } from './release-ci-gate.mjs';

const repository = 'sauron9521/gym-platform';
const sha = 'abcdef0123456789abcdef0123456789abcdef01';
const good = {
  id: 123,
  repository: { id: 1455816474, full_name: repository },
  head_sha: sha,
  head_branch: 'main',
  event: 'push',
  status: 'completed',
  conclusion: 'success',
};

test('release gate accepts exact-commit successful main push CI', () => {
  assert.deepEqual(requireGreenMainCi({ workflow_runs: [good] }, repository, sha), {
    runId: 123,
    sourceSha: sha,
    verified: true,
  });
});

test('Manual release accepts canonical CI only in a trusted manual main context', () => {
  const canonical = 'sauron9521/ovranto';
  const env = {
    GITHUB_REPOSITORY: canonical,
    GITHUB_REPOSITORY_ID: '1455816474',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
  };
  const run = { ...good, repository: { ...good.repository, full_name: canonical } };
  const payload = { total_count: 1, workflow_runs: [{ ...run, workflow_id: 416593012 }] };
  const web = { total_count: 1, workflow_runs: [{ ...run, id: 234, workflow_id: 418574699 }] };
  assert.equal(requireGreenManualReleaseCi(payload, canonical, sha, env, web).webRunId, 234);
  assert.throws(() => requireGreenMainCi(payload, canonical, sha));
  for (const invalid of [
    undefined,
    { total_count: 0, workflow_runs: [] },
    { ...web, total_count: 2 },
    payload,
    { ...web, workflow_runs: [{ ...web.workflow_runs[0], head_sha: 'f'.repeat(40) }] },
    { ...web, workflow_runs: [{ ...web.workflow_runs[0], conclusion: 'failure' }] },
    {
      total_count: 2,
      workflow_runs: [
        web.workflow_runs[0],
        { ...web.workflow_runs[0], id: 235, status: 'in_progress' },
      ],
    },
  ]) {
    assert.throws(() => requireGreenManualReleaseCi(payload, canonical, sha, env, invalid));
  }

  for (const change of [
    { GITHUB_REPOSITORY_ID: '1' },
    { GITHUB_REPOSITORY: repository },
    { GITHUB_REF: 'refs/heads/feature' },
    { GITHUB_EVENT_NAME: 'push' },
  ]) {
    assert.throws(() =>
      requireGreenManualReleaseCi(payload, canonical, sha, { ...env, ...change }, web),
    );
  }
  assert.throws(() =>
    requireGreenManualReleaseCi(
      {
        total_count: 2,
        workflow_runs: [
          payload.workflow_runs[0],
          { ...payload.workflow_runs[0], id: 124, conclusion: 'failure' },
        ],
      },
      canonical,
      sha,
      env,
      web,
    ),
  );
});

test('release gate rejects invalid or absent source-commit CI', () => {
  const changes = [
    { repository: { id: 1455816474, full_name: 'another/repository' } },
    { repository: { id: 1, full_name: repository } },
    { repository: { full_name: repository } },
    { head_sha: 'f'.repeat(40) },
    { head_branch: 'feature' },
    { event: 'workflow_dispatch' },
    { event: 'pull_request' },
    { status: 'in_progress' },
    { conclusion: 'failure' },
    { conclusion: 'cancelled' },
    { id: 0 },
  ];

  for (const change of changes) {
    assert.throws(() =>
      requireGreenMainCi({ workflow_runs: [{ ...good, ...change }] }, repository, sha),
    );
  }
  assert.throws(() => requireGreenMainCi({ workflow_runs: [] }, repository, sha));
  assert.throws(() => requireGreenMainCi({ workflow_runs: [good] }, '../evil', sha));
  assert.throws(() => requireGreenMainCi({ workflow_runs: [good] }, repository, 'main'));
});

test('more recent failure blocks release even when older CI passed', () => {
  const payload = {
    workflow_runs: [
      good,
      { ...good, id: 124, conclusion: 'failure' },
      { ...good, id: 125, event: 'pull_request' },
    ],
  };
  assert.throws(() => requireGreenMainCi(payload, repository, sha));
  assert.equal(
    requireGreenMainCi(
      {
        workflow_runs: [
          { ...good, id: 124 },
          { ...good, id: 123, conclusion: 'failure' },
        ],
      },
      repository,
      sha,
    ).runId,
    124,
  );
});

test('manual release and code bundle workflows verify exact main CI without exposing registry write to PRs', async () => {
  const gate = await readFile(new URL('./require-release-ci.sh', import.meta.url), 'utf8');
  assert.match(gate, /actions\/workflows\/ci\.yml\/runs\?head_sha=/);
  assert.match(gate, /actions\/workflows\/web-integration\.yml\/runs\?head_sha=/);
  assert.match(gate, /node scripts\/release-ci-gate\.mjs .* --manual-release/);
  assert.match(gate, /--manual-release "\$RUNNER_TEMP\/main-web-ci\.json"/);
  for (const path of [
    'release-artifacts.yml',
    'publish-ghcr.yml',
    'release-full-stack.yml',
    'publish-full-stack-ghcr.yml',
    'staging-home-code-bundle.yml',
  ]) {
    const source = await readFile(new URL('../.github/workflows/' + path, import.meta.url), 'utf8');
    assert.match(source, /^on:\n  workflow_dispatch:/m);
    assert.match(source, /github\.ref == 'refs\/heads\/main'/);
    const shaVariable = path.startsWith('publish-') ? 'SOURCE_SHA' : 'GITHUB_SHA';
    assert.ok(source.includes('bash scripts/require-release-ci.sh "$' + shaVariable + '"'));
    assert.doesNotMatch(source, /^\s+(push|pull_request|schedule):/m);
  }

  const release = await readFile(
    new URL('../.github/workflows/release-artifacts.yml', import.meta.url),
    'utf8',
  );
  const publish = await readFile(
    new URL('../.github/workflows/publish-ghcr.yml', import.meta.url),
    'utf8',
  );
  assert.match(release, /node:24-trixie-slim/);
  assert.match(release, /-f apps\/api\/Dockerfile --target runtime/);
  assert.match(release, /-f apps\/api\/Dockerfile --target migrate/);
  assert.match(publish, /PUBLISH_VERIFIED_CANDIDATE/);
  assert.match(publish, /gh attestation verify/);
  assert.doesNotMatch(release, /packages: write|docker push|gh release create/);
  assert.doesNotMatch(publish, /docker build|docker compose|gh release create/);
});
