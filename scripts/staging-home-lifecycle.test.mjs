import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { components } from './full-stack-release.mjs';
import { artifactIdentity, canonicalRepository } from './repository-identity.mjs';
import {
  existingContainerCommand,
  runHomeLifecycle,
  validateExistingHome,
} from './staging-home-lifecycle.mjs';

const project = 'ovranto-staging-home';
const names = ['postgres', 'redis', 'mailpit', 'api', 'landing', 'web', 'trainer', 'admin'];
const dependencies = {
  ...parse(
    readFileSync(new URL('../infra/docker/compose.staging.stateful.yaml', import.meta.url), 'utf8'),
  ).services,
  ...parse(
    readFileSync(new URL('../infra/docker/compose.staging.mail.yaml', import.meta.url), 'utf8'),
  ).services,
};
function fixture(action = 'resume') {
  const images = Object.fromEntries(
    components.map((c, i) => [
      c,
      artifactIdentity(canonicalRepository).fullStackPrefix +
        c +
        '@sha256:' +
        (i + 1).toString(16).repeat(64),
    ]),
  );
  const accepted = {
    project,
    sourceSha: 'a'.repeat(40),
    images,
    networkId: 'f'.repeat(64),
    containers: Object.fromEntries(
      names.map((s, i) => [
        s,
        {
          id: (i + 1).toString(16).repeat(64),
          imageId: 'sha256:' + (i + 1).toString(16).repeat(64),
          configHash: 'c'.repeat(64),
        },
      ]),
    ),
  };
  const observed = {
    containers: Object.fromEntries(
      names.map((s) => [
        s,
        {
          ...accepted.containers[s],
          name: project + '-' + s + '-1',
          project,
          service: s,
          oneoff: 'False',
          imageRef: dependencies[s]?.image ?? images[s === 'api' ? 'runtime' : s],
          networkMode: project + '_default',
          privileged: false,
          restartPolicy: 'no',
          running: action === 'maintenance',
          status: action === 'maintenance' ? 'running' : 'exited',
          health: action === 'maintenance' ? 'healthy' : 'none',
        },
      ]),
    ),
    volumes: ['avatars', 'staging-db', 'staging-redis'].map((v) => ({
      name: project + '_' + v,
      project,
      driver: 'local',
      optionsEmpty: true,
    })),
    network: {
      id: accepted.networkId,
      name: project + '_default',
      project,
      internal: true,
      driver: 'bridge',
    },
  };
  const request = { project, action, confirmation: 'OPERATE_ACCEPTED_HOME_RUNTIME' };
  const events = [];
  const find = (id) => Object.values(observed.containers).find((s) => s.id === id);
  const adapters = {
    async withLock(callback) {
      events.push('lock');
      return callback();
    },
    async verifyAcceptance(a, r) {
      assert.deepEqual(a, accepted);
      assert.deepEqual(r, request);
      events.push('acceptance');
    },
    async inspect() {
      return structuredClone(observed);
    },
    async closeIngress() {
      events.push('close-ingress');
    },
    async assertIsolation() {},
    async executeDocker(args) {
      const item = find(args.at(-1));
      assert.ok(item);
      const action = args[3];
      assert.deepEqual(args, existingContainerCommand(action, item.id));
      events.push(action + ':' + item.service);
      item.running = action === 'start';
      item.status = item.running ? 'running' : 'exited';
      item.health = item.running ? 'starting' : 'none';
    },
    async waitHealthy(id) {
      const item = find(id);
      events.push('healthy:' + item.service);
      item.health = 'healthy';
    },
    async probeRuntime() {
      events.push('probe');
    },
  };
  return {
    request,
    accepted,
    observed,
    adapters,
    events,
    run: () => runHomeLifecycle(request, accepted, adapters),
  };
}

test('resume starts only existing immutable containers in dependency/API/web order and keeps ingress closed', async () => {
  const f = fixture();
  const result = await f.run();
  assert.deepEqual(f.events, [
    'lock',
    'acceptance',
    'close-ingress',
    ...names.flatMap((s) => ['start:' + s, 'healthy:' + s]),
    'probe',
  ]);
  assert.deepEqual(result, {
    project,
    action: 'resume',
    ingressEnabled: false,
    migrationExecuted: false,
    automaticRollback: false,
    automaticRestore: false,
  });
  f.events.length = 0;
  await f.run();
  assert.ok(!f.events.some((e) => e.startsWith('start:')));
});

test('maintenance closes ingress first, stops web/API before dependencies and never deletes state', async () => {
  const f = fixture('maintenance');
  await f.run();
  assert.deepEqual(f.events, [
    'lock',
    'acceptance',
    'close-ingress',
    ...[...names].reverse().map((s) => 'stop:' + s),
  ]);
  assert.equal(f.observed.volumes.length, 3);
  f.events.length = 0;
  await f.run();
  assert.deepEqual(f.events, ['lock', 'acceptance', 'close-ingress']);
});

test('refuses absent authorization or trusted adapters before any operation', async () => {
  for (const mutate of [
    (f) => {
      f.request.project = 'production';
    },
    (f) => {
      f.request.action = 'migrate';
    },
    (f) => {
      f.request.confirmation = 'NO';
    },
    (f) => {
      delete f.adapters.verifyAcceptance;
    },
    (f) => {
      f.accepted.images.runtime = 'latest';
    },
  ]) {
    const f = fixture();
    mutate(f);
    await assert.rejects(f.run());
    assert.deepEqual(f.events, []);
  }
});

test('rejects drift in container identity, image, project, state, volumes and network', async () => {
  for (const mutate of [
    (o) => {
      o.containers.api.id = 'a'.repeat(64);
    },
    (o) => {
      o.containers.api.imageId = 'sha256:' + 'e'.repeat(64);
    },
    (o) => {
      o.containers.api.imageRef = 'latest';
    },
    (o) => {
      o.containers.redis.imageRef = 'redis:latest';
    },
    (o) => {
      o.containers.api.configHash = 'b'.repeat(64);
    },
    (o) => {
      o.containers.api.project = 'dev';
    },
    (o) => {
      o.containers.api.oneoff = 'True';
    },
    (o) => {
      o.containers.api.privileged = true;
    },
    (o) => {
      o.containers.api.status = 'restarting';
    },
    (o) => {
      o.containers.migrate = o.containers.api;
    },
    (o) => {
      delete o.containers.web;
    },
    (o) => {
      o.volumes[0].name = 'dev_avatars';
    },
    (o) => {
      o.volumes[0].optionsEmpty = false;
    },
    (o) => {
      o.network.internal = false;
    },
    (o) => {
      o.network.id = 'a'.repeat(64);
    },
  ]) {
    const f = fixture();
    mutate(f.observed);
    assert.throws(() => validateExistingHome(f.accepted, f.observed));
    await assert.rejects(f.run());
    assert.deepEqual(f.events, ['lock', 'acceptance']);
  }
});

test('acceptance, ingress, health, command and identity failures stop subsequent operations', async () => {
  const a = fixture();
  a.adapters.verifyAcceptance = async () => {
    throw new Error('not accepted');
  };
  await assert.rejects(a.run());
  assert.deepEqual(a.events, ['lock']);
  const b = fixture();
  b.adapters.closeIngress = async () => {
    throw new Error('ingress closure failed');
  };
  await assert.rejects(b.run());
  assert.deepEqual(b.events, ['lock', 'acceptance']);
  const c = fixture();
  c.adapters.waitHealthy = async () => {
    throw new Error('not healthy');
  };
  await assert.rejects(c.run());
  assert.equal(c.events.at(-1), 'start:postgres');
  const d = fixture();
  d.adapters.executeDocker = async () => {
    throw new Error('Docker failure');
  };
  await assert.rejects(d.run());
  assert.equal(d.events.at(-1), 'close-ingress');
  const e = fixture();
  e.adapters.waitHealthy = async () => {
    e.observed.containers.postgres.health = 'healthy';
    e.observed.containers.api.id = 'a'.repeat(64);
  };
  await assert.rejects(e.run());
  assert.equal(e.events.at(-1), 'start:postgres');
  const f = fixture();
  f.adapters.waitHealthy = async () => {};
  await assert.rejects(f.run());
  assert.equal(f.events.at(-1), 'start:postgres');
});

test('command allowlist rejects arbitrary operations and non-immutable identifiers', () => {
  for (const action of ['rm', 'exec', 'pull', 'run', 'restart', 'migrate'])
    assert.throws(() => existingContainerCommand(action, 'a'.repeat(64)));
  for (const identifier of ['--all', 'api', 'ovranto-staging-home-api-1', 'a'.repeat(12)])
    assert.throws(() => existingContainerCommand('stop', identifier));
});

test('resume fails closed before first start and rechecks isolation for every subsequent service', async () => {
  const first = fixture();
  first.adapters.assertIsolation = async () => {
    throw new Error('firewall missing');
  };
  await assert.rejects(first.run());
  assert.ok(!first.events.some((e) => e.startsWith('start:')));
  const drift = fixture();
  let checks = 0;
  drift.adapters.assertIsolation = async () => {
    if (++checks === 2) throw new Error('firewall drift');
  };
  await assert.rejects(drift.run());
  assert.deepEqual(
    drift.events.filter((e) => e.startsWith('start:')),
    ['start:postgres'],
  );
});
