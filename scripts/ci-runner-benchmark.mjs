import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, statfsSync } from 'node:fs';
import { availableParallelism, cpus, freemem, hostname, tmpdir, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRepositoryContext, canonicalRepository } from './repository-identity.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const nodeVersion = 'v24.22.3';
export const pnpmVersion = '12.18.0';
const gib = 1024 ** 3;
export const minFreeBytes = 8 * gib;

export function validateContext({ env, sha, local, host, uid }) {
  assert.match(sha, /^[a-f0-9]{40}$/);
  assert.ok(Number.isInteger(uid) && uid > 0, 'Non-root Linux runner required');
  if (local) {
    assert.notEqual(env.GITHUB_ACTIONS, 'true', 'Local mode is not an Actions bypass');
    return 'local-desktop';
  }
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(assertRepositoryContext(env), canonicalRepository);
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.GITHUB_SHA, sha);
  assert.ok(['github-hosted', 'self-hosted'].includes(env.BENCH_RUNNER_KIND));
  if (env.BENCH_RUNNER_KIND === 'self-hosted') {
    assert.equal(host, 'ovranto-ci-01', 'Dedicated runner required');
  }
  return env.BENCH_RUNNER_KIND;
}

export function workload(store) {
  return [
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
        store,
      ],
    ],
    ['prisma-generate', ['--filter', '@ovranto/api', 'db:generate']],
    ['api-build', ['--filter', '@ovranto/api', 'build']],
    ['api-e2e-typecheck', ['--filter', '@ovranto/api', 'typecheck:e2e']],
    ['athlete-typecheck', ['--filter', '@ovranto/athlete', 'typecheck']],
    ['trainer-typecheck', ['--filter', '@ovranto/trainer', 'typecheck']],
  ];
}

function run(local) {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const kind = validateContext({
    env: process.env,
    sha,
    local,
    host: hostname(),
    uid: process.getuid?.(),
  });
  assert.equal(process.platform, 'linux');
  assert.equal(process.arch, 'x64');
  assert.equal(process.version, nodeVersion);
  const temp = process.env.RUNNER_TEMP && !local ? process.env.RUNNER_TEMP : tmpdir();
  const fs = statfsSync(temp);
  assert.ok(fs.bavail * fs.bsize >= minFreeBytes, 'At least 8 GiB of free space required');
  const directory = mkdtempSync(join(temp, 'ovranto-ci-bench-'));
  try {
    const home = join(directory, 'home');
    const store = join(directory, 'store');
    mkdirSync(home);
    // No host package store, user config, deployment credentials, or CI token.
    // Both rounds share only this disposable home/store, not node_modules.
    const env = {
      PATH: process.env.PATH,
      HOME: home,
      CI: 'true',
      HUSKY: '0',
      NEXT_TELEMETRY_DISABLED: '1',
      OVRANTO_API_INTERNAL_URL: 'http://127.0.0.1:3001',
      GYM_API_INTERNAL_URL: 'http://127.0.0.1:3001',
      LANG: 'C.UTF-8',
      TZ: 'UTC',
    };
    const options = { env, timeout: 5 * 60 * 1000, stdio: 'inherit' };
    const actualPnpm = execFileSync('pnpm', ['--version'], {
      env,
      cwd: root,
      encoding: 'utf8',
      timeout: 30000,
    }).trim();
    assert.equal(actualPnpm, pnpmVersion);
    const archive = execFileSync('git', ['archive', '--format=tar', sha], {
      cwd: root,
      maxBuffer: 128 * 1024 * 1024,
      timeout: 30000,
    });
    const report = {
      schemaVersion: 1,
      sourceSha: sha,
      runner: kind,
      node: process.version,
      pnpm: actualPnpm,
      cpu: cpus()[0]?.model ?? 'unknown',
      logicalCpus: cpus().length,
      availableParallelism: availableParallelism(),
      memoryBytes: totalmem(),
      availableMemoryBytesAtStart: freemem(),
      freeDiskBytesAtStart: fs.bavail * fs.bsize,
      rounds: [],
    };
    for (const name of ['cold-store', 'warm-store']) {
      const cwd = join(directory, name);
      mkdirSync(cwd);
      execFileSync('tar', ['-xf', '-'], { cwd, input: archive, timeout: 30000 });
      const phases = [];
      try {
        for (const [phase, args] of workload(store)) {
          const started = performance.now();
          execFileSync('pnpm', args, { ...options, cwd });
          const elapsedMs = Math.round(performance.now() - started);
          phases.push({ phase, elapsedMs });
          console.log('CI_RUNNER_PHASE ' + JSON.stringify({ round: name, phase, elapsedMs }));
        }
        report.rounds.push({
          name,
          phases,
          totalMs: phases.reduce((sum, phase) => sum + phase.elapsedMs, 0),
        });
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    }
    console.log('CI_RUNNER_BENCHMARK ' + JSON.stringify(report));
    if (!local && process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        '## Isolated runner benchmark (milliseconds)\n\n```json\n' +
          JSON.stringify(report, null, 2) +
          '\n```\n',
      );
    }
    return report;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--local'));
  run(args[0] === '--local');
}
