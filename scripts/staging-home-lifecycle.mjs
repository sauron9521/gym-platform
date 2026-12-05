// HST05b: restricted existing-container lifecycle candidate.
// No CLI, default command adapter, installation or deployment authority.
import assert from 'node:assert/strict';
import { canonicalRepository } from './repository-identity.mjs';
import { validateFullStackDigests, fullStackServices } from './full-stack-digest-identity.mjs';

const project = 'ovranto-staging-home';
const dependencies = ['postgres', 'redis', 'mailpit'];
const web = ['landing', 'web', 'trainer', 'admin'];
const services = [...dependencies, 'api', ...web];
const volumes = ['avatars', 'staging-db', 'staging-redis'].map((v) => project + '_' + v);
const network = project + '_default';
const pinned = {
  postgres:
    'postgres:17-alpine@sha256:526f86d93c6ea08fd3f1fe5605650cacc781b2c6013169a0ad8f42c7d3d84f32',
  redis: 'redis:8-alpine@sha256:7958cfbb9d152f87dadfbc89f1b0b15938f0b81ff8982feb327476f4911935c3',
  mailpit:
    'axllent/mailpit@sha256:23a2ef85bc50853ab3093645d1d64679afd8887e89da5e48a88940c172591a4e',
};
const id = /^[a-f0-9]{64}$/;
const digest = /^sha256:[a-f0-9]{64}$/;
const exact = (object, keys) => assert.deepEqual(Object.keys(object).sort(), [...keys].sort());
const ordered = (list) => [...list].sort();

// Accepted input must come from a trusted deployment acceptance collector,
// not from the current Docker state or an operator-supplied unsigned JSON.
export function validateAcceptedHome(accepted) {
  exact(accepted, ['project', 'sourceSha', 'images', 'containers', 'networkId']);
  assert.equal(accepted.project, project);
  assert.equal(typeof accepted.sourceSha, 'string');
  assert.match(accepted.sourceSha, /^[a-f0-9]{40}$/);
  validateFullStackDigests(accepted.images, canonicalRepository);
  assert.match(accepted.networkId, id);
  exact(accepted.containers, services);
  const ids = [];
  for (const service of services) {
    const entry = accepted.containers[service];
    exact(entry, ['id', 'imageId', 'configHash']);
    assert.match(entry.id, id);
    assert.match(entry.imageId, digest);
    assert.match(entry.configHash, id);
    ids.push(entry.id);
  }
  assert.equal(new Set(ids).size, services.length);
}

// Compare projected Docker metadata only; no env, secret mounts' contents,
// logs or raw inspect payloads enter the lifecycle result.
export function validateExistingHome(accepted, observed) {
  validateAcceptedHome(accepted);
  exact(observed, ['containers', 'volumes', 'network']);
  exact(observed.containers, services);
  assert.deepEqual(ordered(observed.volumes.map((v) => v.name)), ordered(volumes));
  for (const volume of observed.volumes) {
    assert.equal(volume.project, project);
    assert.equal(volume.driver, 'local');
    assert.equal(volume.optionsEmpty, true);
  }
  assert.deepEqual(observed.network, {
    id: accepted.networkId,
    name: network,
    project,
    internal: true,
    driver: 'bridge',
  });
  for (const service of services) {
    const item = observed.containers[service];
    const expected = accepted.containers[service];
    assert.equal(item.id, expected.id);
    assert.equal(item.name, project + '-' + service + '-1');
    assert.equal(item.project, project);
    assert.equal(item.service, service);
    assert.equal(item.oneoff.toLowerCase(), 'false');
    assert.equal(item.imageId, expected.imageId);
    assert.equal(item.configHash, expected.configHash);
    assert.equal(item.imageRef, pinned[service] ?? accepted.images[fullStackServices[service]]);
    assert.equal(item.networkMode, network);
    assert.equal(item.privileged, false);
    assert.equal(item.restartPolicy, 'no');
    assert.ok(['created', 'running', 'exited'].includes(item.status));
    assert.ok(['starting', 'healthy', 'unhealthy', 'none'].includes(item.health));
    assert.equal(item.running, item.status === 'running');
  }
}

// The adapter receives only these exact Docker operations and immutable IDs.
// No compose up/down, migration, build, pull, exec, rm or volume mutation.
export function existingContainerCommand(action, containerId) {
  assert.match(containerId, id);
  assert.ok(['start', 'stop'].includes(action));
  return [
    '--host',
    'unix:///var/run/docker.sock',
    'container',
    action,
    ...(action === 'stop' ? ['--timeout', '30'] : []),
    containerId,
  ];
}

export async function runHomeLifecycle(request, accepted, adapters) {
  exact(request, ['project', 'action', 'confirmation']);
  assert.equal(request.project, project);
  assert.ok(['resume', 'maintenance'].includes(request.action));
  assert.equal(request.confirmation, 'OPERATE_ACCEPTED_HOME_RUNTIME');
  validateAcceptedHome(accepted);
  // These are intentionally required trusted boundaries, with no defaults.
  for (const name of [
    'withLock',
    'verifyAcceptance',
    'inspect',
    'closeIngress',
    'assertIsolation',
    'executeDocker',
    'waitHealthy',
    'probeRuntime',
  ]) {
    assert.equal(typeof adapters?.[name], 'function');
  }
  return adapters.withLock(async () => {
    // Verify exact persisted acceptance, current authorization and recovery
    // evidence under the exclusive deployment lock. A boolean alone is not proof.
    await adapters.verifyAcceptance(accepted, request);
    const inspect = async () => {
      const observed = await adapters.inspect();
      validateExistingHome(accepted, observed);
      return observed;
    };
    await inspect();
    // Both operations leave ingress closed. HST06 owns the separate edge gate.
    await adapters.closeIngress();
    const change = async (service, action) => {
      const before = (await inspect()).containers[service];
      if (action === 'start') await adapters.assertIsolation(accepted);
      if (before.running !== (action === 'start')) {
        await adapters.executeDocker(existingContainerCommand(action, before.id));
      }
      if (action === 'start') {
        await adapters.waitHealthy(before.id);
        const after = (await inspect()).containers[service];
        assert.equal(after.running, true);
        assert.equal(after.health, 'healthy');
      } else {
        assert.equal((await inspect()).containers[service].running, false);
      }
    };
    if (request.action === 'maintenance') {
      for (const service of [...web].reverse()) await change(service, 'stop');
      await change('api', 'stop');
      for (const service of [...dependencies].reverse()) await change(service, 'stop');
    } else {
      for (const service of dependencies) await change(service, 'start');
      await change('api', 'start');
      for (const service of web) await change(service, 'start');
      await adapters.assertIsolation(accepted);
      await adapters.probeRuntime(accepted);
    }
    const final = await inspect();
    for (const service of services) {
      assert.equal(final.containers[service].running, request.action === 'resume');
      if (request.action === 'resume') assert.equal(final.containers[service].health, 'healthy');
    }
    return {
      project,
      action: request.action,
      ingressEnabled: false,
      migrationExecuted: false,
      automaticRollback: false,
      automaticRestore: false,
    };
  });
}
