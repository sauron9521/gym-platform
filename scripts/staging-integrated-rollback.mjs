// Manual, disposable full-stack two-release drill. Never targets a persistent host.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canonicalHostedPairRequests,
  pairRequests,
  verifyCanonicalHostedReleasePair,
  verifyReleasePair,
} from './staging-release-pair.mjs';
import { canonicalRepository, legacyRepository } from './repository-identity.mjs';
import { withStagingIntegration, validateImageOnlyChange } from './staging-integration-fixture.mjs';
import {
  createDataProbe,
  assertDataContinuity,
  assertForwardLedger,
} from './staging-data-continuity.mjs';
import { probeIntegratedApi, probeIntegratedWeb } from './staging-integrated-runner.mjs';
import {
  exerciseSyntheticAccount,
  rotateSyntheticAccount,
  verifyFunctionalResponse,
  verifyPersistedProfile,
} from './staging-functional-smoke.mjs';
import { probeStagingMail } from './full-stack-staging-mail.mjs';
import { writeRollbackEvidence } from './staging-home-rollback-evidence.mjs';

export function validateRollbackRequest(env) {
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(
    env.GITHUB_WORKFLOW_REF,
    env.GITHUB_REPOSITORY + '/.github/workflows/staging-integrated-rollback.yml@refs/heads/main',
  );
  return env.GITHUB_REPOSITORY === canonicalRepository
    ? canonicalHostedPairRequests(env)
    : pairRequests(env);
}

const runtime = ['api', 'landing', 'web', 'trainer', 'admin'];
const dependencies = ['postgres', 'redis', 'mailpit'];
function revalidate(context) {
  const actual = JSON.parse(context.compose('config', '--format', 'json'));
  context.validate(actual);
  assert.deepEqual(actual, context.model);
}
function assertRunning(context, services) {
  for (const service of services) {
    const id = context.compose('ps', '-q', service);
    assert.match(id, /^[a-f0-9]{12,64}$/);
    const info = JSON.parse(context.docker('inspect', id))[0];
    assert.equal(info.Config.Labels['com.docker.compose.project'], context.model.name);
    assert.equal(info.Config.Labels['com.docker.compose.service'], service);
    assert.equal(info.Config.Image, context.model.services[service].image);
    assert.equal(info.State.Running, true);
  }
}
function start(context, services, replace = false) {
  revalidate(context);
  context.compose(
    'up',
    '-d',
    '--no-build',
    '--pull',
    'never',
    '--wait',
    '--wait-timeout',
    '90',
    ...(replace ? ['--no-deps', '--force-recreate'] : []),
    ...services,
  );
  assertRunning(context, services);
}
function migrate(context) {
  revalidate(context);
  context.compose('run', '--rm', '--no-deps', '--pull', 'never', 'migrate');
}

// Credentials are synthetic, held only in memory. No ports are exposed.
// Docker exec arguments may be visible to privileged runner processes.
function applicationHttp(getContext) {
  return async (method, path, body, bearer) => {
    assert.match(path, /^\/(auth|users)\/[a-z0-9/-]+$/);
    const code = `const q=JSON.parse(process.argv[1]);const headers={accept:'application/json'};if(q.body!==undefined)headers['content-type']='application/json';if(q.bearer)headers.authorization='Bearer '+q.bearer;(async()=>{const r=await fetch('http://127.0.0.1:3000'+q.path,{method:q.method,headers,body:q.body===undefined?undefined:JSON.stringify(q.body),redirect:'error',signal:AbortSignal.timeout(20000)});const text=await r.text();if(text.length>500000)throw Error('oversize');console.log(JSON.stringify({status:r.status,body:text?JSON.parse(text):{},headers:[...r.headers]}))})().catch(()=>process.exit(1))`;
    const response = JSON.parse(
      getContext().compose(
        'exec',
        '-T',
        'api',
        'node',
        '-e',
        code,
        JSON.stringify({ method, path, body, bearer }),
      ),
    );
    return { ...response, headers: new Headers(response.headers) };
  };
}

export async function rehearseRollback(
  previous,
  target,
  makeProbe = createDataProbe,
  makeHttp = applicationHttp,
) {
  revalidate(previous);
  revalidate(target);
  assert.match(previous.model.name, /^ovranto-integrated-[a-f0-9]{16}$/);
  const refs = Object.fromEntries(
    [
      ['runtime', 'api'],
      ['migrate', 'migrate'],
      ['landing', 'landing'],
      ['web', 'web'],
      ['trainer', 'trainer'],
      ['admin', 'admin'],
    ].map(([component, service]) => [component, target.model.services[service].image]),
  );
  validateImageOnlyChange(previous.model, target.model, refs);
  for (const image of previous.dependencyImages)
    previous.docker('pull', '--platform', 'linux/amd64', image);
  let active = previous;
  const http = makeHttp(() => active);
  const media = {
    write(name, value) {
      active.compose(
        'exec',
        '-T',
        'api',
        'node',
        '-e',
        "require('node:fs').writeFileSync('/app/uploads/avatars/'+process.argv[1],process.argv[2],{flag:'wx'})",
        name,
        value,
      );
    },
    hash(name) {
      return active.compose(
        'exec',
        '-T',
        'api',
        'node',
        '-e',
        "const fs=require('node:fs');console.log(require('node:crypto').createHash('sha256').update(fs.readFileSync('/app/uploads/avatars/'+process.argv[1])).digest('hex'))",
        name,
      );
    },
  };
  try {
    start(previous, dependencies);
    migrate(previous);
    start(previous, runtime);
    probeIntegratedApi(previous.compose);
    probeStagingMail(previous.compose);
    probeIntegratedWeb(previous.compose);
    let account = await exerciseSyntheticAccount(http);
    const probe = makeProbe(previous, media);
    const baseline = probe.seed();
    const backup = probe.backup();
    backup.verify();
    console.log(
      'Rollback drill: previous runtime, authenticated profile, marker data and backup verified',
    );

    // Forward migration while previous runtime remains running.
    migrate(target);
    assertRunning(previous, runtime);
    const expanded = probe.read();
    assertForwardLedger(baseline.ledger, expanded.ledger);
    assertDataContinuity(baseline, expanded);
    backup.verify();
    account = await rotateSyntheticAccount(http, account);
    probeIntegratedApi(previous.compose);
    probeIntegratedWeb(previous.compose);
    console.log('Rollback drill: previous runtime compatible with forward-migrated database');

    // Only runtime services are replaced; dependencies are not recreated.
    start(target, runtime, true);
    active = target;
    probeIntegratedApi(target.compose);
    probeIntegratedWeb(target.compose);
    account = await rotateSyntheticAccount(http, account);
    const updated = await http('PATCH', '/users/me', { weight: 82.5 }, account.accessToken);
    verifyFunctionalResponse('profileUpdated', updated.status, updated.body);
    verifyPersistedProfile(updated.body, account, 82.5);
    const upgraded = probe.read();
    assertDataContinuity(expanded, upgraded);
    assert.equal(upgraded.fingerprint, expanded.fingerprint);
    backup.verify();
    console.log('Rollback drill: target runtime healthy; authenticated profile write preserved');

    // This is the explicitly requested test rollback, not an automatic failure handler.
    // Never invoke the previous migration image again.
    assertRunning(target, runtime);
    start(previous, runtime, true);
    active = previous;
    probeIntegratedApi(previous.compose);
    probeIntegratedWeb(previous.compose);
    await rotateSyntheticAccount(http, account, 82.5);
    const restored = probe.read();
    assertDataContinuity(upgraded, restored);
    assert.equal(restored.fingerprint, expanded.fingerprint);
    backup.verify();
    console.log(
      'Rollback drill: previous runtime restored on target schema and target-written data',
    );
  } finally {
    previous.compose('down', '--volumes', '--remove-orphans');
  }
  console.log(
    'Signed two-release disposable rollback PASS, cleanup complete; no database downgrade or restore.',
  );
}

export async function runRollbackRehearsal(
  env,
  verify = env.GITHUB_REPOSITORY === canonicalRepository
    ? verifyCanonicalHostedReleasePair
    : verifyReleasePair,
  withModel = withStagingIntegration,
  rehearse = rehearseRollback,
) {
  const request = validateRollbackRequest(env);
  const canonical = env.GITHUB_REPOSITORY === canonicalRepository;
  const previousRepository = canonical ? request.previous.artifactRepository : legacyRepository;
  const targetRepository = canonical ? request.target.artifactRepository : legacyRepository;
  console.log('Rollback stage: verifying signed release pair');
  const pair = await verify(env);
  console.log('Rollback stage: signed release pair verified; rendering isolated models');
  await withModel(
    pair.previous.images,
    (previous) => {
      const target = previous.renderAlternate(pair.target.images);
      console.log('Rollback stage: both isolated Compose models validated; beginning rehearsal');
      return rehearse(previous, target);
    },
    targetRepository,
    previousRepository,
  );
  return pair;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.equal(process.argv.length, 2);
    const pair = await runRollbackRehearsal(process.env);
    if (process.env.GITHUB_REPOSITORY === canonicalRepository) {
      console.log('Rollback stage: writing exact run-attempt evidence');
      writeRollbackEvidence(process.env, pair);
    }
  } catch {
    console.error('Signed disposable two-release rehearsal failed; no live rollback authorized.');
    process.exitCode = 1;
  }
}
