// Explicitly authorized hosted-runner rehearsal only. No persistent deployment target.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifySignedRelease, validateRequest } from './full-stack-signed-staging.mjs';
import { withStagingIntegration } from './staging-integration-fixture.mjs';
import { probeStagingMail } from './full-stack-staging-mail.mjs';
import { components } from './full-stack-release.mjs';

export function validateIntegratedRequest(env) {
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.GITHUB_REPOSITORY, 'sauron9521/gym-platform');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(
    env.GITHUB_WORKFLOW_REF,
    env.GITHUB_REPOSITORY + '/.github/workflows/staging-integrated.yml@refs/heads/main',
  );
  assert.equal(env.CONFIRM_INTEGRATED, 'RUN_SIGNED_INTEGRATED_REHEARSAL');
  const request = { ...env, CONFIRM_STAGING: 'RUN_SIGNED_FULL_STACK_REHEARSAL' };
  validateRequest(request);
  return request;
}

const webServices = ['landing', 'web', 'trainer', 'admin'];

export function probeIntegratedApi(compose) {
  compose(
    'exec',
    '-T',
    'api',
    'node',
    '-e',
    "const assert=require('node:assert/strict');(async()=>{const r=await fetch('http://127.0.0.1:3000/health/ready',{signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);assert.equal((await r.json()).status,'ok')})().catch(()=>process.exit(1))",
  );
}

export function probeIntegratedWeb(compose) {
  for (const [service, path] of [
    ['landing', '/uk'],
    ['web', '/login'],
    ['trainer', '/login'],
    ['admin', '/sign-in'],
  ]) {
    compose(
      'exec',
      '-T',
      service,
      'node',
      '-e',
      "const assert=require('node:assert/strict');(async()=>{const r=await fetch('http://127.0.0.1:3000" +
        path +
        "',{signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);assert.ok((await r.text()).includes('<html'));assert.notEqual(process.getuid(),0)})().catch(()=>process.exit(1))",
    );
    if (service !== 'landing')
      compose(
        'exec',
        '-T',
        service,
        'node',
        '-e',
        "const assert=require('node:assert/strict');(async()=>{const r=await fetch('http://127.0.0.1:3000/backend/health/ready',{signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);assert.equal((await r.json()).status,'ok')})().catch(()=>process.exit(1))",
      );
  }
}

export function rehearseValidatedModel({ compose, docker, model, dependencyImages, validate }) {
  // Recheck the effective config before the first mutating command.
  const rendered = JSON.parse(compose('config', '--format', 'json'));
  validate(rendered);
  assert.deepEqual(rendered, model);
  for (const image of dependencyImages) docker('pull', '--platform', 'linux/amd64', image);
  try {
    compose(
      'up',
      '-d',
      '--no-build',
      '--pull',
      'never',
      '--wait',
      '--wait-timeout',
      '90',
      'postgres',
      'redis',
      'mailpit',
    );
    console.log('Integrated dependencies healthy');
    compose('run', '--rm', '--no-deps', '--pull', 'never', 'migrate');
    console.log('Explicit disposable migration completed');
    compose('up', '-d', '--no-build', '--pull', 'never', '--wait', '--wait-timeout', '90', 'api');
    probeIntegratedApi(compose);
    probeStagingMail(compose);
    console.log('Integrated API readiness and authenticated SMTPS passed');
    compose(
      'up',
      '-d',
      '--no-build',
      '--pull',
      'never',
      '--wait',
      '--wait-timeout',
      '90',
      ...webServices,
    );
    probeIntegratedWeb(compose);
  } finally {
    // The model was validated in a fresh randomly named project; only its volumes are removed.
    compose('down', '--volumes', '--remove-orphans');
  }
  console.log(
    'Integrated signed rehearsal PASS: authenticated dependencies, explicit migration, API, SMTPS, four web services and cleanup.',
  );
}

export async function runIntegratedRehearsal(
  env,
  verify = verifySignedRelease,
  withModel = withStagingIntegration,
) {
  const request = validateIntegratedRequest(env);
  const { receipt } = await verify(request);
  const images = Object.fromEntries(components.map((c) => [c, receipt.images[c].ref]));
  await withModel(images, rehearseValidatedModel);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.equal(process.argv.length, 2);
    await runIntegratedRehearsal(process.env);
  } catch {
    console.error('Signed integrated rehearsal failed; no live deployment authorized.');
    process.exitCode = 1;
  }
}
