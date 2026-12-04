import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';

const workflow = parse(
  readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'),
);
const quality = workflow.jobs['quality-workspaces'];
const steps = quality.steps;
const find = (name) => steps.find((step) => step.name === name);
const expected = {
  turbo: ['.turbo/cache'],
  next: [
    'apps/athlete/.next/cache',
    'apps/website/.next/cache',
    'apps/admin/.next/cache',
    'apps/trainer/.next/cache',
  ],
};

test('hosted build snapshots are graph-scoped, separate and daily rather than per commit', () => {
  for (const [kind, paths] of Object.entries(expected)) {
    const restore = find('Restore ' + kind + ' build cache');
    const save = find('Save ' + kind + ' build cache snapshot');
    assert.equal(restore.uses, 'actions/cache/restore@v6');
    assert.equal(save.uses, 'actions/cache/save@v6');
    assert.deepEqual(restore.with.path.trim().split('\n'), paths);
    assert.equal(save.with.path, restore.with.path);
    assert.match(restore.with.key, /runner\.os/);
    assert.match(restore.with.key, /runner\.arch/);
    assert.match(restore.with.key, /build-cache-identity\.outputs\.node/);
    assert.match(restore.with.key, /build-cache-identity\.outputs\.day/);
    for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'turbo.json', 'package.json']) {
      assert.ok(restore.with.key.includes(file));
    }
    assert.ok(restore.with.key.includes('-build-v2-' + kind + '-'));
    assert.doesNotMatch(restore.with.key, /github\.sha/);
    const prefix = restore.with['restore-keys'].trim();
    assert.equal(
      prefix,
      restore.with.key.replace(/\$\{\{ steps\.build-cache-identity\.outputs\.day \}\}$/, ''),
    );
    assert.equal(
      save.with.key,
      '$' + '{{ steps.' + kind + '-build-cache.outputs.cache-primary-key }}',
    );
    assert.match(save.if, /success\(\)/);
    assert.match(save.if, /github\.event_name == 'push'/);
    assert.match(save.if, /github\.ref == 'refs\/heads\/main'/);
    assert.match(save.if, /cache-hit != 'true'/);
    assert.match(restore.if, /runner\.environment == 'github-hosted'/);
    assert.ok(save.if.includes(restore.if));
    assert.ok(
      steps.indexOf(save) >
        steps.indexOf(find('Full workspace regression for main and cross-cutting changes')),
    );
  }
  const identity = find('Resolve build cache identity');
  assert.match(identity.run, /date -u/);
  assert.match(identity.run, /process.version/);
});

test('Next caches are not restored for API-only or mobile-only changes', () => {
  const condition = find('Restore next build cache').if;
  for (const scope of ['full', 'web', 'landing', 'trainer', 'admin']) {
    assert.ok(condition.includes('outputs.' + scope + " == 'true'"));
  }
  assert.doesNotMatch(condition, /outputs\.(api|mobile|workspaces)/);
  assert.match(find('Restore turbo build cache').if, /outputs\.workspaces/);
  assert.match(find('Report incremental build cache restore').run, /Next: not selected/);
  assert.match(find('Report incremental build cache restore').run, /prior matching graph cache/);
});

test('API install jobs reuse hosted pnpm store and keep frozen installs', () => {
  for (const name of ['api-migration', 'api-docker']) {
    const jobs = workflow.jobs[name].steps;
    const pnpm = jobs.findIndex((step) => step.uses === 'pnpm/action-setup@v6');
    const node = jobs.findIndex((step) => step.uses === 'actions/setup-node@v7');
    assert.ok(pnpm >= 0 && node > pnpm);
    assert.equal(
      jobs[node].with.cache,
      '$' + "{{ runner.environment == 'github-hosted' && 'pnpm' || '' }}",
    );
    assert.equal(jobs[node].with['package-manager-cache'], false);
    assert.equal(jobs[node].with['cache-dependency-path'], 'pnpm-lock.yaml');
    assert.ok(jobs.some((step) => step.run === 'pnpm install --frozen-lockfile'));
  }
});
