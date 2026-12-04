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
  for (const name of ['ci.yml', 'web-integration.yml']) {
    for (const job of Object.values(readWorkflow(name).jobs)) {
      const steps = job.steps ?? [];
      const pnpmIndex = steps.findIndex((step) => step.uses === 'pnpm/action-setup@v6');
      if (pnpmIndex < 0) continue;
      const local = steps.findIndex((step) => step.run === 'bash scripts/ci-local-cache.sh pnpm');
      if (job['runs-on'] === 'windows-latest') {
        assert.equal(local, -1);
        continue;
      }
      assert.ok(local >= 0 && local < pnpmIndex, job.name);
      assert.equal(steps[local].if, "runner.environment == 'self-hosted'");
      for (const step of steps.filter((s) => s.uses === 'actions/setup-node@v7')) {
        if (step.with?.cache) {
          assert.equal(
            step.with.cache,
            "${{ runner.environment == 'github-hosted' && 'pnpm' || '' }}",
          );
          assert.equal(step.with['package-manager-cache'], false);
        }
      }
      for (const step of steps.filter((s) => s.run?.includes('pnpm install'))) {
        assert.ok(step.run.includes('--frozen-lockfile'), job.name);
      }
    }
  }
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
