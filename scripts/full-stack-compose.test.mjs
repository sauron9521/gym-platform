import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { reportRehearsalStartupFailure } from './full-stack-rehearsal.mjs';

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
    /if: needs\.changes\.outputs\.full == 'true'\n\s+run: node scripts\/full-stack-rehearsal\.mjs/,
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
