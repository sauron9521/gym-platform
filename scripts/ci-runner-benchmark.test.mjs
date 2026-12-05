import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';
import { nodeVersion, pnpmVersion, validateContext, workload } from './ci-runner-benchmark.mjs';

const sha = 'a'.repeat(40);
const env = {
  GITHUB_ACTIONS: 'true',
  GITHUB_REPOSITORY: 'sauron9521/ovranto',
  GITHUB_REPOSITORY_ID: '1455816474',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_SHA: sha,
  BENCH_RUNNER_KIND: 'github-hosted',
};
const context = { env, sha, local: false, host: 'hosted', uid: 1000 };

test('benchmark distinguishes local, hosted and dedicated runner contexts and rejects unsafe execution', () => {
  assert.equal(validateContext(context), 'github-hosted');
  const self = { ...env, BENCH_RUNNER_KIND: 'self-hosted' };
  assert.equal(validateContext({ ...context, env: self, host: 'ovranto-ci-01' }), 'self-hosted');
  assert.equal(validateContext({ ...context, env: {}, local: true }), 'local-desktop');
  for (const overrides of [
    { sha: 'main' },
    { uid: 0 },
    { local: true },
    { env: self },
    { env: { ...env, GITHUB_SHA: 'b'.repeat(40) } },
    { env: { ...env, GITHUB_REPOSITORY_ID: '1' } },
    { env: { ...env, GITHUB_REPOSITORY: 'sauron9521/gym-platform' } },
    { env: { ...env, GITHUB_EVENT_NAME: 'pull_request' } },
    { env: { ...env, GITHUB_REF: 'refs/heads/feature' } },
    { env: { ...env, BENCH_RUNNER_KIND: 'unknown' } },
    { env: { ...env, GITHUB_ACTIONS: 'false' } },
  ])
    assert.throws(() => validateContext({ ...context, ...overrides }));
});

test('both rounds use identical scoped frozen workload and a disposable store', () => {
  assert.deepEqual(workload('/tmp/disposable'), [
    [
      'install',
      [
        '--filter',
        'ovranto',
        '--filter',
        '@ovranto/api...',
        '--filter',
        '@ovranto/athlete...',
        '--filter',
        '@ovranto/trainer...',
        'install',
        '--frozen-lockfile',
        '--store-dir',
        '/tmp/disposable',
      ],
    ],
    ['prisma-generate', ['--filter', '@ovranto/api', 'db:generate']],
    ['api-build', ['--filter', '@ovranto/api', 'build']],
    ['api-e2e-typecheck', ['--filter', '@ovranto/api', 'typecheck:e2e']],
    ['athlete-typecheck', ['--filter', '@ovranto/athlete', 'typecheck']],
    ['trainer-typecheck', ['--filter', '@ovranto/trainer', 'typecheck']],
  ]);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.packageManager, 'pnpm@' + pnpmVersion);
  const source = readFileSync(new URL('./ci-runner-benchmark.mjs', import.meta.url), 'utf8');
  assert.match(source, /\['cold-store', 'warm-store'\]/);
  assert.match(source, /OVRANTO_API_INTERNAL_URL: 'http:\/\/127\.0\.0\.1:3001'/);
  assert.match(source, /GYM_API_INTERNAL_URL: 'http:\/\/127\.0\.0\.1:3001'/);
  assert.match(source, /\['archive', '--format=tar', sha\]/);
  assert.match(source, /rmSync\(cwd, \{ recursive: true, force: true \}\)/);
  assert.doesNotMatch(
    source,
    /\.\.\.process.env|process.env.GH_TOKEN|docker (run|build|push)|db:migrate/,
  );
});

test('benchmark is manual main-only, read-only, and self-hosted opt-in', () => {
  const w = parse(
    readFileSync(new URL('../.github/workflows/ci-runner-benchmark.yml', import.meta.url), 'utf8'),
  );
  assert.deepEqual(Object.keys(w.on), ['workflow_dispatch']);
  assert.equal(w.on.workflow_dispatch.inputs.include_self_hosted.default, false);
  assert.deepEqual(w.permissions, { contents: 'read' });
  assert.equal(w.concurrency['cancel-in-progress'], false);
  const j = w.jobs.benchmark;
  assert.match(j.if, /github.ref == 'refs\/heads\/main'/);
  assert.match(
    j.if,
    /!inputs.include_self_hosted \|\| inputs.confirmation == 'BENCHMARK_DEDICATED_CI'/,
  );
  assert.match(j.strategy.matrix.kind, /\["github-hosted","self-hosted"\].*\["github-hosted"\]/);
  assert.match(j['runs-on'], /\["self-hosted","linux","x64","ovranto-ci"\]/);
  assert.equal(j.strategy['fail-fast'], false);
  assert.equal(j['timeout-minutes'], 15);
  assert.equal(j.steps[0].with['persist-credentials'], false);
  assert.match(j.steps[1].run, /test "\$EXPECTED_RUNNER" = "\$ACTUAL_RUNNER"/);
  assert.match(j.steps[1].run, /test "\$\(hostname\)" = ovranto-ci-01/);
  assert.deepEqual(j.steps[2].with, {
    'node-version': nodeVersion.slice(1),
    'package-manager-cache': false,
  });
  assert.equal(j.steps.at(-1).run, 'node scripts/ci-runner-benchmark.mjs');
  assert.ok(j.steps.every((step) => !step['continue-on-error']));
});
