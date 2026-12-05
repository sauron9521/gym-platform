import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';
import { parse } from 'yaml';

const root = new URL('../', import.meta.url);
const workflow = parse(readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8'));
const expected = {
  'infra-contracts': [
    'bash infra/tofu/verify.sh',
    'bash infra/ansible/verify.sh',
    'bash infra/security/verify.sh',
    'bash infra/bootstrap/verify.sh',
    'bash infra/services/verify.sh',
  ],
  'staging-contracts': [
    'node scripts/staging-env-fixture.mjs',
    'node scripts/staging-digest-fixture.mjs',
    'node scripts/staging-stateful-fixture.mjs',
    'node scripts/staging-smtps-fixture.mjs',
    'node scripts/staging-integration-fixture.mjs',
    'node scripts/staging-home-fixture.mjs',
    'node scripts/staging-data-continuity-fixture.mjs',
  ],
  'recovery-contracts': [
    'bash infra/recovery/verify-pitr.sh',
    'bash infra/recovery/pgbackrest/verify.sh',
    'bash infra/recovery/redis/verify.sh',
    'bash infra/recovery/restic/verify.sh',
    'bash ops/monitoring/alert-delivery/verify.sh',
    'bash infra/release/verify-archive.sh',
  ],
};

test('isolated contracts keep every fixture and gate without workspace setup', () => {
  for (const [id, commands] of Object.entries(expected)) {
    const job = workflow.jobs[id];
    assert.deepEqual(
      job.steps.filter((step) => step.run).map((step) => step.run),
      commands,
    );
    assert.equal(job.if, 'needs.changes.outputs.' + id.replaceAll('-', '_') + " == 'true'");
    assert.equal(job.needs, 'changes');
    assert.ok(workflow.jobs.quality.needs.includes(id));
    const actions = job.steps.filter((step) => step.uses);
    assert.equal(actions[0].with['persist-credentials'], false);
    assert.equal(actions.length, id === 'infra-contracts' ? 1 : 2);
    if (id !== 'infra-contracts') {
      assert.match(actions[1].uses, /^actions\/setup-node@[a-f0-9]{40}$/);
      assert.deepEqual(actions[1].with, { 'node-version': '24', 'package-manager-cache': false });
    }
    for (const step of job.steps) {
      assert.equal(step.if, undefined);
      assert.equal(step['continue-on-error'], undefined);
    }
  }
});

// A fresh snapshot outside the checkout must import these host modules with
// built-in Node APIs only. Docker and release operations are not invoked.
test('staging and archive helper modules import without workspace dependencies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cio17-stdlib-'));
  try {
    const files = [
      'staging-env-fixture',
      'staging-digest-fixture',
      'staging-integration-fixture',
      'staging-home-model',
      'staging-data-continuity',
      'full-stack-release',
      'full-stack-staging-mail',
    ];
    // Copy the entire scripts tree, including relative transitive imports.
    // No node_modules or user environment is copied.
    const source = new URL('scripts/', root);
    cpSync(source, join(dir, 'scripts'), {
      recursive: true,
      filter: (path) => !path.split(/[\\/]/).includes('node_modules'),
    });
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        files.map((name) => "await import('./scripts/" + name + ".mjs');").join('\n'),
      ],
      {
        cwd: dir,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
        stdio: 'pipe',
        timeout: 10000,
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
