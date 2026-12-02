// First-install orchestration, no default mutation adapter or live CLI.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { loadHomeModel, project } from './staging-home-model.mjs';
import { validateHomeReleaseRequest, prepareHomeRelease } from './staging-home-release.mjs';
import { validateHomeHostInventory } from './staging-home-host.mjs';

const dependencies = ['postgres', 'redis', 'mailpit'];
const web = ['landing', 'web', 'trainer', 'admin'];
const up = (...services) => [
  'up',
  '-d',
  '--no-build',
  '--pull',
  'never',
  '--wait',
  '--wait-timeout',
  '90',
  ...services,
];

// Explicit owner confirmation is necessary but not sufficient. Every
// privileged boundary must be implemented by a separately trusted caller.
export async function installHomeCandidate(request, adapters) {
  assert.deepEqual(Object.keys(request).sort(), ['confirmation', 'directory', 'release']);
  assert.equal(request.confirmation, 'INSTALL_SIGNED_HOME_STAGING');
  assert.equal(request.directory, '/etc/ovranto/staging-home/inputs');
  validateHomeReleaseRequest(request.release);
  for (const key of [
    'withLock',
    'verifyOwnerApproval',
    'verifyTrustedPaths',
    'closeIngress',
    'inventory',
    'verifyRecovery',
    'verifyRelease',
    'render',
    'docker',
    'prepareIsolation',
    'assertIsolation',
    'probeApi',
    'probeWeb',
    'recordAcceptance',
  ]) {
    assert.equal(typeof adapters?.[key], 'function');
  }
  return adapters.withLock(async () => {
    await adapters.verifyOwnerApproval(request);
    await adapters.verifyTrustedPaths(request.directory);
    await adapters.closeIngress();
    validateHomeHostInventory(await adapters.inventory());
    // The first-install recovery gate includes an independent isolated
    // restore drill and a fresh empty-target check, not a fabricated backup.
    await adapters.verifyRecovery(request.release);
    const plan = await prepareHomeRelease(request.release, adapters.verifyRelease(request.release));
    assert.equal(plan.project, project);
    assert.equal(plan.deploymentAuthorized, false);
    assert.equal(plan.pair.target.sourceSha, request.release.target.sourceSha);
    const context = await loadHomeModel(
      request.directory,
      plan.pair.target.images,
      adapters.render,
    );
    const check = async () => {
      await adapters.verifyTrustedPaths(request.directory);
      const current = await loadHomeModel(
        request.directory,
        plan.pair.target.images,
        adapters.render,
      );
      assert.ok(isDeepStrictEqual(current, context), 'Effective home model drift');
    };
    const docker = (args) =>
      adapters.docker(['--host', 'unix:///var/run/docker.sock', ...args], context.environment);
    const compose = async (...args) => {
      await check();
      await adapters.assertIsolation();
      await adapters.docker([...context.prefix, ...args], context.environment);
    };
    // Pull only reviewed dependency digests; application images have already
    // been pulled and inspected by the existing signed verifier.
    for (const service of dependencies)
      await docker(['pull', '--platform', 'linux/amd64', context.model.services[service].image]);
    await check();
    // Recheck absence before creating the dedicated network. The trusted
    // adapter establishes the actual bridge and firewall without app ports.
    validateHomeHostInventory(await adapters.inventory());
    await adapters.prepareIsolation(context.prefix, context.model, context.environment);
    await compose(...up(...dependencies));
    await compose('run', '--rm', '--no-deps', '--pull', 'never', 'migrate');
    await compose(...up('api'));
    await adapters.probeApi();
    await compose(...up(...web));
    await adapters.probeWeb();
    await check();
    await adapters.assertIsolation();
    // Only trusted projected evidence may be persisted; never raw config.
    await adapters.recordAcceptance({
      project,
      sourceSha: plan.pair.target.sourceSha,
      images: plan.pair.target.images,
      rollback: plan.rollback,
    });
    return {
      project,
      sourceSha: plan.pair.target.sourceSha,
      localInstallCompleted: true,
      ingressEnabled: false,
      automaticRollback: false,
      automaticRestore: false,
    };
    // No finally/down/cleanup: preserve state and stop on failure.
  });
}
