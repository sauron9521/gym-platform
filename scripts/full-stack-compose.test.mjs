import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import {
  reportRehearsalStartupFailure,
  resolveCiApiImages,
  runFullStackRehearsal,
} from './full-stack-rehearsal.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const full = read('infra/docker/compose.full-stack.yaml');
const rehearsal = read('infra/docker/compose.rehearsal.yaml');
const runner = read('scripts/full-stack-rehearsal.mjs');
const workflow = read('.github/workflows/ci.yml');

test('full-stack pilot is a separate project and preserves API-only release contract', () => {
  assert.match(full, /^name: gym-platform-full-stack-pilot$/m);
  assert.match(full, /ADMIN_APP_URL: \$\{ADMIN_APP_URL:\?/);
  assert.match(full, /TRAINER_APP_URL: \$\{TRAINER_APP_URL:\?/);
  assert.match(full, /OVRANTO_API_INTERNAL_URL: http:\/\/api:3000/);
  assert.match(full, /GYM_API_INTERNAL_URL: http:\/\/api:3000/);
  assert.match(full, /condition: service_healthy/);
  for (const app of ['website', 'athlete', 'trainer', 'admin']) {
    assert.ok(full.includes('dockerfile: apps/' + app + '/Dockerfile'));
  }
  assert.equal((full.match(/127\.0\.0\.1:/g) ?? []).length, 4);
  assert.doesNotMatch(full, /^  (postgres|redis|migrate):/m);
  assert.match(read('infra/docker/compose.prod.yaml'), /^name: gym-platform-api$/m);
  assert.match(read('infra/docker/compose.digest.prod.yaml'), /DEPLOY_RUNTIME_IMAGE:\?/);
});

test('rehearsal isolates database, credentials, networking and one-shot migration', () => {
  assert.match(rehearsal, /internal: true/);
  assert.equal((rehearsal.match(/ports: !reset \[\]/g) ?? []).length, 5);
  assert.doesNotMatch(rehearsal, /external: true|container_name:/);
  assert.match(rehearsal, /NOTIFICATION_DISPATCH_ENABLED: 'false'/);
  assert.match(rehearsal, /NOTIFICATION_EMAIL_ENABLED: 'false'/);
  assert.match(runner, /@postgres:5432\/gym_rehearsal/);
  assert.match(runner, /createMailOverlay/);
  assert.match(read('scripts/full-stack-staging-mail.mjs'), /smtps:\/\/mailpit:465/);
  assert.match(runner, /randomBytes\(8\)/);
  assert.match(runner, /--project-name/);
  assert.match(runner, /--env-file/);
  assert.match(runner, /validated = true/);
  assert.match(runner, /'run', '--rm', '--no-deps', '--pull', 'never', 'migrate'/);
  assert.match(runner, /'down', '--volumes', '--remove-orphans'/);
  assert.doesNotMatch(runner, /db:seed|db:reset|docker system prune/);
  assert.match(
    workflow,
    /if: needs\.changes\.outputs\.full == 'true'\n\s+env:\n\s+CI_REUSE_FRONTEND_SMOKES: [^\n]+\n\s+CI_RUNNER_ENVIRONMENT: [^\n]+\n\s+run: node scripts\/full-stack-rehearsal\.mjs/,
  );
});

test('startup diagnostics are restricted to service states and bounded, redacted database logs', () => {
  const commands = [];
  const messages = [];
  reportRehearsalStartupFailure({
    read: (...command) => {
      commands.push(command);
      return command[0] === 'logs' ? 'x'.repeat(20_000) + ' password=secret' : 'postgres exited';
    },
    report: (message) => messages.push(message),
    redact: ['secret'],
  });
  assert.deepEqual(commands, [
    ['ps', '--all', '--format', '{{.Service}} {{.State}} {{.Health}} {{.ExitCode}}'],
    ['logs', '--no-color', '--tail', '80', 'postgres'],
  ]);
  assert.match(messages[0], /postgres exited/);
  assert.match(messages[1], /password=\[redacted\]/);
  assert.doesNotMatch(messages.join('\n'), /secret/);
  assert.ok(messages[1].length < 16_100);
  const validation = runner.indexOf('validated = true');
  const diagnostics = runner.indexOf('reportRehearsalStartupFailure({', validation);
  assert.ok(validation >= 0 && diagnostics > validation);
});

test('unavailable startup diagnostics do not throw or disclose subprocess errors', () => {
  const messages = [];
  reportRehearsalStartupFailure({
    read: () => {
      throw new Error('private command details');
    },
    report: (message) => messages.push(message),
  });
  assert.deepEqual(messages, [
    'Rehearsal service states: unavailable',
    'Rehearsal PostgreSQL logs: unavailable',
  ]);
});

test('CI reuses only exact-checkout runtime and migration image identities', () => {
  const sourceSha = 'a'.repeat(40);
  const env = { GITHUB_ACTIONS: 'true', GITHUB_SHA: sourceSha };
  const tags = [];
  const inspect = (tag) => {
    tags.push(tag);
    const target = tag === 'ovranto-api:runtime-ci' ? 'runtime' : 'migrate';
    return {
      Id: 'sha256:' + (target === 'runtime' ? '1' : '2').repeat(64),
      Config: {
        Labels: { 'org.opencontainers.image.revision': sourceSha, 'org.ovranto.ci.target': target },
      },
    };
  };
  assert.deepEqual(resolveCiApiImages({ env, sourceSha, inspect }), {
    api: 'sha256:' + '1'.repeat(64),
    migrate: 'sha256:' + '2'.repeat(64),
  });
  assert.deepEqual(tags, ['ovranto-api:runtime-ci', 'ovranto-api:migrate-ci']);
  for (const invalid of [
    { env: { ...env, GITHUB_ACTIONS: 'false' } },
    { env: { ...env, GITHUB_SHA: 'b'.repeat(40) } },
    { sourceSha: 'main' },
    { inspect: () => ({ Id: 'latest' }) },
    {
      inspect: (tag) => {
        const image = inspect(tag);
        image.Config.Labels['org.opencontainers.image.revision'] = 'b'.repeat(40);
        return image;
      },
    },
    {
      inspect: (tag) => {
        const image = inspect(tag);
        image.Config.Labels['org.ovranto.ci.target'] = 'wrong';
        return image;
      },
    },
    { inspect: (tag) => ({ ...inspect(tag), Id: 'sha256:' + '1'.repeat(64) }) },
  ]) {
    assert.throws(() => resolveCiApiImages({ env, sourceSha, inspect, ...invalid }));
  }
  assert.match(
    workflow,
    /--target runtime --label "org.opencontainers.image.revision=\$GITHUB_SHA" --label org.ovranto.ci.target=runtime/,
  );
  assert.match(
    workflow,
    /--target migrate --label "org.opencontainers.image.revision=\$GITHUB_SHA" --label org.ovranto.ci.target=migrate/,
  );
  assert.match(workflow, /run: node scripts\/full-stack-rehearsal\.mjs --reuse-ci-api/);
  assert.match(
    runner,
    /imageServices.filter\(\(service\) => !Object.hasOwn\(ciImages, service\)\)/,
  );
});

test('CI reuse cannot bypass signed-release or load-rehearsal boundaries', async () => {
  await assert.rejects(
    runFullStackRehearsal({ reuseCiApi: true, signedImages: {} }),
    /cannot be combined/,
  );
  await assert.rejects(
    runFullStackRehearsal({ reuseCiApi: true, loadProfile: true }),
    /cannot be combined/,
  );
  await assert.rejects(
    runFullStackRehearsal({ smokeCiFrontends: true }),
    /requires full hosted CI API reuse/,
  );
});

test('hosted API builds share a local Bake graph; self-hosted builds remain sequential', () => {
  const bake = read('infra/docker/ci-api-bake.hcl');
  assert.match(bake, /targets = \["runtime", "migrate"\]/);
  assert.match(bake, /dockerfile\s*= "apps\/api\/Dockerfile"/);
  assert.match(bake, /"org.opencontainers.image.revision" = GITHUB_SHA/);
  for (const target of ['runtime', 'migrate']) {
    const block = bake.split('target "' + target + '" {')[1];
    assert.ok(block);
    assert.match(block, /inherits = \["_api"\]/);
    assert.ok(block.includes('target   = "' + target + '"'));
    assert.ok(block.includes('tags     = ["ovranto-api:' + target + '-ci"]'));
    assert.ok(block.includes('"org.ovranto.ci.target" = "' + target + '"'));
  }
  assert.doesNotMatch(bake, /type=registry|cache-to|cache-from|secrets|ssh/);
  const hosted = workflow
    .split('      - name: Build runtime and migration images together (no deployment)\n')[1]
    .split('\n      - name:')[0];
  assert.match(hosted, /runner.environment == 'github-hosted'/);
  assert.ok(hosted.includes('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"'));
  assert.ok(
    hosted.includes(
      'docker buildx bake --builder default --file infra/docker/ci-api-bake.hcl --load --progress plain runtime migrate',
    ),
  );
  assert.doesNotMatch(hosted, /--push|continue-on-error/);
  for (const title of [
    'Build production runtime image (no deployment)',
    'Build one-shot migration image (no migration execution)',
  ]) {
    const step = workflow.split('      - name: ' + title + '\n')[1].split('\n      - name:')[0];
    assert.match(step, /runner.environment == 'self-hosted'/);
    assert.match(step, /docker build -f apps\/api\/Dockerfile/);
  }
});

test('CI rehearsal reports phase duration without recording credentials or changing signed mode', () => {
  assert.match(runner, /if \(ciImages\) \{\s*console.log\(\s*'CI_REHEARSAL_PHASE '/);
  assert.match(runner, /elapsedMs: Math.round\(now - phaseStarted\)/);
  for (const phase of [
    'validate-compose',
    'build-images',
    'dependency-readiness',
    'migrate',
    'application-readiness',
    'application-and-mail-probes',
    'edge-probes',
    'replica-probes',
    'recovery-probes',
    'cleanup',
  ]) {
    assert.ok(runner.includes("phase('" + phase + "')"));
  }
});
