import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';
import { parse } from 'yaml';

const script = fileURLToPath(new URL('./ci-local-cache.sh', import.meta.url));
const readWorkflow = (name) =>
  parse(readFileSync(new URL('../.github/workflows/' + name, import.meta.url), 'utf8'));

test('persistent caches are selected only for self-hosted Linux jobs; hosted and Windows caches remain available', () => {
  const action = parse(
    readFileSync(new URL('../.github/actions/setup-workspace/action.yml', import.meta.url), 'utf8'),
  );
  assert.equal(action.runs.using, 'composite');
  const [local, pnpm, node] = action.runs.steps;
  assert.equal(local.run, 'bash scripts/ci-local-cache.sh pnpm');
  assert.equal(local.shell, 'bash');
  assert.equal(local.if, "runner.environment == 'self-hosted' && runner.os == 'Linux'");
  assert.match(pnpm.uses, /^pnpm\/action-setup@[a-f0-9]{40}$/);
  assert.match(node.uses, /^actions\/setup-node@[a-f0-9]{40}$/);
  assert.equal(node.with['node-version'], '24');
  assert.equal(
    node.with.cache,
    '$' + "{{ runner.environment == 'github-hosted' && 'pnpm' || '' }}",
  );
  assert.equal(node.with['package-manager-cache'], false);
  assert.equal(node.with['cache-dependency-path'], 'pnpm-lock.yaml');
  let consumers = 0;
  for (const name of ['ci.yml', 'web-integration.yml']) {
    for (const job of Object.values(readWorkflow(name).jobs)) {
      const steps = job.steps ?? [];
      const installs = steps.filter((step) =>
        /^pnpm (?:--filter [^ ]+ )*install --frozen-lockfile$/.test(step.run ?? ''),
      );
      if (!installs.length) continue;
      const setup = steps.findIndex((step) => step.uses === './.github/actions/setup-workspace');
      const checkout = steps.findIndex((step) => step.uses?.startsWith('actions/checkout@'));
      assert.ok(checkout >= 0 && setup > checkout, job.name);
      assert.equal(steps[checkout].with['persist-credentials'], false);
      assert.equal(steps[setup].if, undefined);
      for (const step of installs) {
        assert.ok(steps.indexOf(step) > setup, job.name);
        assert.ok(step.run.includes('--frozen-lockfile'), job.name);
      }
      assert.ok(!steps.some((step) => step.uses?.startsWith('pnpm/action-setup@')), job.name);
      consumers++;
    }
  }
  assert.equal(consumers, 11);
  const steps = readWorkflow('ci.yml').jobs['quality-workspaces'].steps;
  assert.match(
    steps.find((s) => s.uses === 'actions/cache/restore@v6').if,
    /runner.environment == 'github-hosted'/,
  );
  for (const mode of ['restore-build', 'save-build']) {
    const step = steps.find((s) => s.run === 'bash scripts/ci-local-cache.sh ' + mode);
    assert.match(step.if, /runner.environment == 'self-hosted'/);
    assert.equal(step['continue-on-error'], true);
    assert.equal(
      step.env.CI_BUILD_CACHE_GRAPH,
      '$' + '{{ steps.build-cache-identity.outputs.graph }}',
    );
    assert.equal(
      step.env.CI_BUILD_CACHE_NODE,
      '$' + '{{ steps.build-cache-identity.outputs.node }}',
    );
    assert.match(step.env.CI_BUILD_CACHE_NEXT, /outputs.web/);
    if (mode === 'save-build') {
      assert.match(step.if, /github.event_name == 'push'/);
      assert.match(step.if, /github.ref == 'refs\/heads\/main'/);
    }
  }
});

test.skipIf(process.platform !== 'linux')(
  'persistent cache survives workspace cleanup and stores only approved build paths',
  () => {
    const root = mkdtempSync(join(tmpdir(), 'ovranto-ci-cache-'));
    const workspace = join(root, 'workspace');
    const toolCache = join(root, 'tool-cache');
    const githubEnv = join(root, 'github-env');
    const env = {
      ...process.env,
      RUNNER_TOOL_CACHE: toolCache,
      GITHUB_WORKSPACE: workspace,
      GITHUB_ENV: githubEnv,
      CI_BUILD_CACHE_GRAPH: 'a'.repeat(64),
      CI_BUILD_CACHE_NODE: 'v24.1.0',
      CI_BUILD_CACHE_NEXT: 'true',
      GITHUB_EVENT_NAME: 'push',
      GITHUB_REF: 'refs/heads/main',
    };
    const run = (mode, overrides = {}) =>
      execFileSync('bash', [script, mode], { env: { ...env, ...overrides }, encoding: 'utf8' });
    try {
      mkdirSync(workspace);
      mkdirSync(toolCache);
      run('pnpm');
      const config = Object.fromEntries(
        readFileSync(githubEnv, 'utf8')
          .trim()
          .split('\n')
          .map((line) => line.split('=')),
      );
      assert.ok(config.PNPM_CONFIG_STORE_DIR.startsWith(toolCache + '/ovranto-pnpm-store-'));
      assert.ok(config.NPM_CONFIG_CACHE.startsWith(toolCache + '/ovranto-npm-cache-'));
      assert.ok(existsSync(config.PNPM_CONFIG_STORE_DIR));
      writeFileSync(join(config.PNPM_CONFIG_STORE_DIR, 'fixture'), 'persistent');
      run('pnpm');
      assert.equal(
        readFileSync(join(config.PNPM_CONFIG_STORE_DIR, 'fixture'), 'utf8'),
        'persistent',
      );

      mkdirSync(join(workspace, '.turbo/cache'), { recursive: true });
      mkdirSync(join(workspace, 'apps/athlete/.next/cache'), { recursive: true });
      mkdirSync(join(workspace, 'node_modules'));
      writeFileSync(join(workspace, '.turbo/cache/artifact'), 'turbo');
      writeFileSync(join(workspace, 'apps/athlete/.next/cache/artifact'), 'next');
      writeFileSync(join(workspace, 'node_modules/fixture'), 'not cached');
      writeFileSync(join(workspace, '.env'), 'not cached');
      run('save-build');
      assert.throws(() => run('save-build', { GITHUB_EVENT_NAME: 'pull_request' }));
      assert.throws(() => run('save-build', { GITHUB_REF: 'refs/heads/feature' }));
      rmSync(workspace, { recursive: true });
      mkdirSync(workspace);
      run('restore-build', { CI_BUILD_CACHE_GRAPH: 'b'.repeat(64) });
      assert.equal(existsSync(join(workspace, '.turbo/cache/artifact')), false);
      run('restore-build', { CI_BUILD_CACHE_NODE: 'v24.2.0' });
      assert.equal(existsSync(join(workspace, '.turbo/cache/artifact')), false);
      run('restore-build', { CI_BUILD_CACHE_NEXT: 'false' });
      assert.equal(readFileSync(join(workspace, '.turbo/cache/artifact'), 'utf8'), 'turbo');
      assert.equal(existsSync(join(workspace, 'apps/athlete/.next/cache/artifact')), false);
      run('restore-build');
      assert.equal(readFileSync(join(workspace, '.turbo/cache/artifact'), 'utf8'), 'turbo');
      assert.equal(
        readFileSync(join(workspace, 'apps/athlete/.next/cache/artifact'), 'utf8'),
        'next',
      );
      assert.equal(existsSync(join(workspace, 'node_modules')), false);
      assert.equal(existsSync(join(workspace, '.env')), false);

      // Apparent size limit, without actually allocating a gigabyte.
      const oversized = join(workspace, '.turbo/cache/oversized');
      writeFileSync(oversized, '');
      truncateSync(oversized, 1073741825);
      assert.match(run('save-build', { CI_BUILD_CACHE_NEXT: 'false' }), /size\/free-space guard/);
      rmSync(oversized);
      rmSync(join(workspace, '.turbo/cache'), { recursive: true });
      run('restore-build', { CI_BUILD_CACHE_NEXT: 'false' });
      assert.equal(readFileSync(join(workspace, '.turbo/cache/artifact'), 'utf8'), 'turbo');
      assert.equal(existsSync(oversized), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
