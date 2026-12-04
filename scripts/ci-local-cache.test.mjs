import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
      const installs = steps.filter((step) => step.run?.includes('pnpm install'));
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
  assert.equal(consumers, 15);
  const steps = readWorkflow('ci.yml').jobs['quality-workspaces'].steps;
  assert.match(
    steps.find((s) => s.uses === 'actions/cache/restore@v6').if,
    /runner.environment == 'github-hosted'/,
  );
  for (const mode of ['restore-build', 'save-build']) {
    const step = steps.find((s) => s.run === 'bash scripts/ci-local-cache.sh ' + mode);
    assert.match(step.if, /runner.environment == 'self-hosted'/);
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
    };
    const run = (mode) => execFileSync('bash', [script, mode], { env, encoding: 'utf8' });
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
      rmSync(workspace, { recursive: true });
      mkdirSync(workspace);
      run('restore-build');
      assert.equal(readFileSync(join(workspace, '.turbo/cache/artifact'), 'utf8'), 'turbo');
      assert.equal(
        readFileSync(join(workspace, 'apps/athlete/.next/cache/artifact'), 'utf8'),
        'next',
      );
      assert.equal(existsSync(join(workspace, 'node_modules')), false);
      assert.equal(existsSync(join(workspace, '.env')), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
