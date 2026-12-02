import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createHomeHealth, validateHomeProbeCommand } from './staging-home-health.mjs';
import { homeComposePrefix } from './staging-home-model.mjs';
import { hostPaths, validateHomeCommand } from './staging-home-executor.mjs';

function fixture() {
  const prefix = homeComposePrefix(hostPaths.inputs);
  const environment = { LANG: 'C' };
  const calls = [];
  const health = createHomeHealth({
    guard: async () => {
      calls.push('guard');
    },
    execute: async (args, env) => {
      assert.equal(env, environment);
      validateHomeCommand(args, 'probe');
      calls.push(args);
    },
    prefix,
    environment,
  });
  return { prefix, calls, health };
}

test('reuses exact API, authenticated SMTPS, web and API rewrite probes in order', async () => {
  const f = fixture();
  assert.throws(() => f.health.assertComplete());
  await assert.rejects(f.health.probeWeb());
  await f.health.probeApi();
  assert.equal(f.calls.length, 4);
  assert.throws(() => f.health.assertComplete());
  await f.health.probeWeb();
  f.health.assertComplete();
  const commands = f.calls.filter(Array.isArray).map((a) => a.slice(f.prefix.length));
  assert.equal(commands.length, 9);
  assert.deepEqual(
    commands.map((a) => a[2]),
    ['api', 'api', 'landing', 'web', 'web', 'trainer', 'trainer', 'admin', 'admin'],
  );
  assert.match(commands[0].at(-1), /health\/ready/);
  assert.match(commands[1].at(-1), /fixture@example\.test/);
  assert.match(commands[1].at(-1), /MailMessageError/);
  assert.equal(commands.filter((a) => a.at(-1).includes('/backend/health/ready')).length, 3);
  await assert.rejects(f.health.probeApi());
  await assert.rejects(f.health.probeWeb());
});

test('rejects any arbitrary exec, alternate project, shell or altered probe', async () => {
  const f = fixture();
  await f.health.probeApi();
  const valid = f.calls.find(Array.isArray);
  validateHomeProbeCommand(valid, f.prefix);
  for (const args of [
    [...f.prefix, 'exec', '-T', 'api', 'sh'],
    [...valid, 'extra'],
    [...valid.slice(0, -1), 'process.exit(0)'],
    valid.map((v) => (v === 'ovranto-staging-home' ? 'dev' : v)),
  ])
    assert.throws(() => validateHomeCommand(args, 'probe'));
  assert.throws(() => validateHomeCommand(valid, 'install'));
});

test('guard or failed probe stops further operations and does not permit retry', async () => {
  const prefix = homeComposePrefix(hostPaths.inputs);
  for (const failure of ['guard', 'execute']) {
    let guards = 0,
      executions = 0;
    const health = createHomeHealth({
      prefix,
      environment: {},
      guard: async () => {
        if (++guards === 2 && failure === 'guard') throw new Error('isolation drift');
      },
      execute: async () => {
        if (++executions === 2 && failure === 'execute') throw new Error('probe failed');
      },
    });
    await assert.rejects(health.probeApi());
    assert.equal(guards, 2);
    assert.equal(executions, failure === 'guard' ? 1 : 2);
    await assert.rejects(health.probeWeb());
    await assert.rejects(health.probeApi());
    assert.throws(() => health.assertComplete());
  }
});
