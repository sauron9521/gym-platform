import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, vi } from 'vitest';
import {
  repositoryId,
  legacyRepository,
  canonicalRepository,
  assertRepository,
  assertRepositoryContext,
  assertRepositoryName,
  artifactIdentity,
} from './repository-identity.mjs';
import { requireGreenMainCi } from './release-ci-gate.mjs';
import { identity, targets, components, validateRun, builder } from './full-stack-release.mjs';
import { validatePublisherRun, validateRequest } from './full-stack-signed-staging.mjs';
import { publicationTargets } from './ghcr-promotion.mjs';
import { run } from './roadmap-milestones.mjs';

const sha = 'a'.repeat(40);
const id = '123';
const metadata = (full_name) => ({ id: repositoryId, full_name });

test('only exact legacy and canonical names with the immutable numeric REST ID are trusted', () => {
  for (const name of [legacyRepository, canonicalRepository]) {
    assert.equal(assertRepository(metadata(name), name), name);
    assert.equal(
      assertRepositoryContext({
        GITHUB_REPOSITORY: name,
        GITHUB_REPOSITORY_ID: String(repositoryId),
      }),
      name,
    );
    for (const repo of [
      undefined,
      { full_name: name },
      { id: 1, full_name: name },
      { id: String(repositoryId), full_name: name },
      metadata(name === legacyRepository ? canonicalRepository : legacyRepository),
      metadata('attacker/ovranto'),
    ]) {
      assert.throws(() => assertRepository(repo, name));
    }
    for (const wrongId of [undefined, repositoryId, '1', '0' + repositoryId]) {
      assert.throws(() =>
        assertRepositoryContext({ GITHUB_REPOSITORY: name, GITHUB_REPOSITORY_ID: wrongId }),
      );
    }
  }
  for (const name of [
    undefined,
    'ovranto',
    'attacker/ovranto',
    'sauron9521/OVRANTO',
    'sauron9521/ovranto/',
    'sauron9521/other',
  ]) {
    assert.throws(() => assertRepositoryName(name));
    assert.throws(() => artifactIdentity(name));
  }
});

test('artifact era remains exact: both families produce eight distinct expected namespaces and unchanged component identities', () => {
  for (const name of [legacyRepository, canonicalRepository]) {
    const era = artifactIdentity(name);
    assert.equal(era.repository, name);
    assert.equal(era.runtime, 'ghcr.io/' + name);
    assert.equal(era.migrate, 'ghcr.io/' + name + '-migrate');
    assert.ok(Object.isFrozen(era));
    const tag = ':sha-' + sha + '-run-' + id;
    assert.deepEqual(publicationTargets(name, sha, id), {
      runtime: era.runtime + tag,
      migrate: era.migrate + tag,
    });
    assert.deepEqual(
      targets(identity(name, sha, id)),
      Object.fromEntries(components.map((c) => [c, era.fullStackPrefix + c + tag])),
    );
    const source = identity(name, sha, id);
    const run = {
      id: Number(id),
      repository: metadata(name),
      head_sha: sha,
      head_branch: 'main',
      event: 'workflow_dispatch',
      status: 'completed',
      conclusion: 'success',
      path: builder,
    };
    validateRun(run, source);
    assert.throws(() =>
      validateRun(
        {
          ...run,
          repository: metadata(name === legacyRepository ? canonicalRepository : legacyRepository),
        },
        source,
      ),
    );
    validatePublisherRun(
      { ...run, path: '.github/workflows/publish-full-stack-ghcr.yml' },
      name,
      sha,
      id,
    );
    assert.throws(() =>
      validatePublisherRun(
        {
          ...run,
          repository: { id: 2, full_name: name },
          path: '.github/workflows/publish-full-stack-ghcr.yml',
        },
        name,
        sha,
        id,
      ),
    );
  }
});

test('new-name releases remain NO-GO and incorrect same-name metadata cannot fall back to green CI', () => {
  const good = {
    id: 123,
    repository: metadata(legacyRepository),
    head_sha: sha,
    head_branch: 'main',
    event: 'push',
    status: 'completed',
    conclusion: 'success',
  };
  assert.equal(requireGreenMainCi({ workflow_runs: [good] }, legacyRepository, sha).verified, true);
  assert.throws(() =>
    requireGreenMainCi(
      {
        workflow_runs: [
          good,
          { ...good, id: 124, repository: { id: 1, full_name: legacyRepository } },
        ],
      },
      legacyRepository,
      sha,
    ),
  );
  assert.throws(
    () =>
      requireGreenMainCi(
        { workflow_runs: [{ ...good, repository: metadata(canonicalRepository) }] },
        canonicalRepository,
        sha,
      ),
    /cutover NO-GO/,
  );
  assert.throws(
    () =>
      validateRequest({
        GITHUB_REPOSITORY: canonicalRepository,
        GITHUB_REF: 'refs/heads/main',
        CONFIRM_STAGING: 'RUN_SIGNED_FULL_STACK_REHEARSAL',
        SOURCE_SHA: sha,
        RELEASE_RUN_ID: id,
        PUBLISH_SHA: 'b'.repeat(40),
        PUBLISH_RUN_ID: '456',
      }),
    /cutover NO-GO/,
  );
});

const env = (repo) => ({
  GITHUB_REPOSITORY: repo,
  GITHUB_REPOSITORY_ID: String(repositoryId),
  GITHUB_REF: 'refs/heads/main',
  GITHUB_TOKEN: 'synthetic-test-token',
  ROADMAP_MODE: 'preview',
});

test('milestone preview validates both exact current names against actual metadata before listing', async () => {
  for (const repo of [legacyRepository, canonicalRepository]) {
    const mock = vi.fn(async (url, options) => {
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'error');
      const path = 'https://api.github.com/repos/' + repo;
      assert.ok(url.startsWith(path));
      return { ok: true, json: async () => (url === path ? metadata(repo) : []) };
    });
    vi.stubGlobal('fetch', mock);
    try {
      await run(env(repo));
      assert.equal(mock.mock.calls.length, 3);
      assert.equal(mock.mock.calls[0][0], 'https://api.github.com/repos/' + repo);
    } finally {
      vi.unstubAllGlobals();
    }
  }
});

test('milestone apply rejects missing context, incorrect metadata and redirects before any listing or write', async () => {
  const request = {
    ...env(canonicalRepository),
    ROADMAP_MODE: 'apply',
    ROADMAP_CONFIRM: 'APPLY_MILESTONES',
  };
  const mock = vi.fn();
  vi.stubGlobal('fetch', mock);
  try {
    await assert.rejects(run({ ...request, GITHUB_REPOSITORY_ID: '1' }));
    await assert.rejects(run({ ...request, GITHUB_REPOSITORY: 'attacker/ovranto' }));
    assert.equal(mock.mock.calls.length, 0);
    for (const result of [
      metadata(legacyRepository),
      { id: 1, full_name: canonicalRepository },
      { full_name: canonicalRepository },
    ]) {
      mock.mockReset().mockResolvedValue({ ok: true, json: async () => result });
      await assert.rejects(run(request));
      assert.equal(mock.mock.calls.length, 1);
      assert.equal(mock.mock.calls[0][1].method, 'GET');
      assert.equal(mock.mock.calls[0][1].redirect, 'error');
    }
    mock.mockReset().mockRejectedValue(new Error('redirect'));
    await assert.rejects(run(request));
    assert.equal(mock.mock.calls.length, 1);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('release and publish workflows run the scoped execution gate before builds and pushes', async () => {
  for (const name of [
    'release-artifacts',
    'release-full-stack',
    'publish-ghcr',
    'publish-full-stack-ghcr',
  ]) {
    const source = await readFile(
      new URL('../.github/workflows/' + name + '.yml', import.meta.url),
      'utf8',
    );
    assert.ok(source.includes('node scripts/release-ci-gate.mjs'));
    assert.match(source, /node scripts\/release-ci-gate\.mjs .* --manual-release/);
    const gate = source.indexOf('node scripts/release-ci-gate.mjs');
    for (const action of ['docker build ', 'docker push ']) {
      const at = source.indexOf(action);
      if (at >= 0) assert.ok(gate < at);
    }
  }
});

test('offline six-image archive fixture uses the shared trusted name without a synthetic repository exception', async () => {
  const fixture = await readFile(
    new URL('../infra/release/verify-archive.sh', import.meta.url),
    'utf8',
  );
  assert.match(
    fixture,
    /import \{ legacyRepository \} from "\.\/scripts\/repository-identity\.mjs"/,
  );
  assert.match(fixture, /console\.log\(legacyRepository\)/);
  assert.doesNotMatch(fixture, /repo=fixture\/|repo=.*GITHUB_REPOSITORY/);
  assert.throws(() => identity('fixture/inf08-archive', sha, id));
});
