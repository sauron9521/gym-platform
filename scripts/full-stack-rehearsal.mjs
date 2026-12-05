import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { smokeCiFrontendImages } from './ci-frontend-image-smokes.mjs';
import { createMailOverlay, mailSettings, probeStagingMail } from './full-stack-staging-mail.mjs';
import { probeConnectionBudget } from './full-stack-connection-budget.mjs';
import { probeFullStackReplicas } from './full-stack-replicas.mjs';
import { probeFullStackRecovery } from './full-stack-recovery.mjs';
import { probeStagingEdge } from './full-stack-staging-edge.mjs';
import { validateFullStackDigests } from './full-stack-digest-identity.mjs';
import { legacyRepository } from './repository-identity.mjs';

// Only invoked after the random Compose project has passed isolation validation.
// Diagnostics are bounded, best-effort and must not replace the startup failure.
export function reportRehearsalStartupFailure({ read, report, redact = [] }) {
  const secrets = redact.filter(Boolean).sort((a, b) => b.length - a.length);
  for (const [label, command] of [
    [
      'service states',
      ['ps', '--all', '--format', '{{.Service}} {{.State}} {{.Health}} {{.ExitCode}}'],
    ],
    ['PostgreSQL logs', ['logs', '--no-color', '--tail', '80', 'postgres']],
  ]) {
    try {
      let detail = read(...command);
      for (const secret of secrets) detail = detail.replaceAll(secret, '[redacted]');
      report('Rehearsal ' + label + ':\n' + detail.slice(-16_000));
    } catch {
      report('Rehearsal ' + label + ': unavailable');
    }
  }
}

// The CI-only fast path accepts no external tags, registry references or arbitrary
// IDs. Resolve both images before changing any local tag or starting Compose.
export function resolveCiApiImages({ env, sourceSha, inspect }) {
  assert.equal(env.GITHUB_ACTIONS, 'true', 'API image reuse is GitHub CI only');
  assert.match(sourceSha, /^[a-f0-9]{40}$/, 'Invalid source SHA');
  assert.equal(env.GITHUB_SHA, sourceSha, 'CI checkout SHA mismatch');
  const images = {};
  for (const [service, target] of [
    ['api', 'runtime'],
    ['migrate', 'migrate'],
  ]) {
    const tag = 'ovranto-api:' + target + '-ci';
    const image = inspect(tag);
    assert.match(image?.Id ?? '', /^sha256:[a-f0-9]{64}$/, 'Invalid local image identity');
    assert.equal(
      image.Config?.Labels?.['org.opencontainers.image.revision'],
      sourceSha,
      'Wrong image source revision',
    );
    assert.equal(image.Config?.Labels?.['org.ovranto.ci.target'], target, 'Wrong CI image target');
    images[service] = image.Id;
  }
  assert.notEqual(images.api, images.migrate, 'API and migration images must differ');
  return images;
}

export async function runFullStackRehearsal({
  signedImages,
  loadProfile = false,
  reuseCiApi = false,
  smokeCiFrontends = false,
} = {}) {
  assert.ok(
    !reuseCiApi || (!signedImages && !loadProfile),
    'CI image reuse cannot be combined with signed or load mode',
  );
  assert.ok(
    !smokeCiFrontends ||
      (reuseCiApi &&
        process.env.GITHUB_ACTIONS === 'true' &&
        process.env.CI_RUNNER_ENVIRONMENT === 'github-hosted'),
    'Frontend image reuse requires full hosted CI API reuse',
  );
  const root = fileURLToPath(new URL('../', import.meta.url));
  const ciImages = reuseCiApi
    ? resolveCiApiImages({
        env: process.env,
        sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], {
          cwd: root,
          encoding: 'utf8',
        }).trim(),
        inspect: (tag) =>
          JSON.parse(
            execFileSync('docker', ['image', 'inspect', tag, '--format', '{{json .}}'], {
              cwd: root,
              encoding: 'utf8',
            }),
          ),
      })
    : null;

  if (signedImages) {
    validateFullStackDigests(
      Object.fromEntries(
        Object.entries(signedImages).map(([component, image]) => [component, image.ref]),
      ),
      legacyRepository,
    );
  }
  const project = 'ovranto-rehearsal-' + randomBytes(8).toString('hex');
  const directory = mkdtempSync(join(tmpdir(), 'ovranto-rehearsal-'));
  const envFile = join(directory, 'rehearsal.env');
  const password = randomBytes(24).toString('hex');
  const values = {
    REHEARSAL_PROJECT: project,
    REHEARSAL_DB_PASSWORD: password,
    DATABASE_URL: 'postgresql://rehearsal:' + password + '@postgres:5432/gym_rehearsal',
    REDIS_URL: 'redis://redis:6379',
    JWT_SECRET: randomBytes(48).toString('hex'),
    JWT_ISSUER: 'https://api.rehearsal.invalid',
    APP_URL: 'https://app.rehearsal.invalid',
    ADMIN_APP_URL: 'https://admin.rehearsal.invalid',
    TRAINER_APP_URL: 'https://coach.rehearsal.invalid',
    CORS_ORIGINS:
      'https://app.rehearsal.invalid,https://admin.rehearsal.invalid,https://coach.rehearsal.invalid',
    ...mailSettings,
  };
  writeFileSync(
    envFile,
    Object.entries(values)
      .map(([k, v]) => k + '=' + v)
      .join('\n') + '\n',
    { mode: 0o600 },
  );
  // Do not inherit DATABASE_URL, SMTP credentials, COMPOSE_* or feature flags.
  const env = Object.fromEntries(
    [
      'PATH',
      'HOME',
      'USER',
      'LANG',
      'LC_ALL',
      'DOCKER_CONFIG',
      'XDG_RUNTIME_DIR',
      'SYSTEMROOT',
      'USERPROFILE',
      'APPDATA',
      'TEMP',
      'TMP',
      'HTTPS_PROXY',
      'HTTP_PROXY',
      'NO_PROXY',
    ]
      .filter((k) => process.env[k] !== undefined)
      .map((k) => [k, process.env[k]]),
  );
  env.COMPOSE_PARALLEL_LIMIT = '1';
  const args = [
    'compose',
    '--project-name',
    project,
    '--env-file',
    envFile,
    '-f',
    'infra/docker/compose.prod.yaml',
    '-f',
    'infra/docker/compose.full-stack.yaml',
    '-f',
    'infra/docker/compose.rehearsal.yaml',
  ];
  const mail = createMailOverlay(directory);
  const mailOverlay = join(directory, 'mail.json');
  writeFileSync(mailOverlay, JSON.stringify(mail.yaml), { mode: 0o600 });
  args.push('-f', mailOverlay);
  const imageServices = ['api', 'landing', 'web', 'trainer', 'admin', 'migrate'];
  const expectedImages = Object.fromEntries(
    imageServices.map((service) => [
      service,
      signedImages
        ? signedImages[service === 'api' ? 'runtime' : service].ref
        : project + '-' + service + ':local',
    ]),
  );
  if (signedImages) {
    const override = join(directory, 'signed-digests.yaml');
    writeFileSync(
      override,
      'services:\n' +
        imageServices
          .map(
            (service) =>
              '  ' +
              service +
              ':\n    image: ' +
              expectedImages[service] +
              '\n    build: !reset null\n',
          )
          .join(''),
      { mode: 0o600 },
    );
    args.push('-f', override);
  }
  const options = { cwd: root, env, encoding: 'utf8', timeout: 15 * 60 * 1000 };
  const compose = (...command) =>
    execFileSync('docker', [...args, ...command], { ...options, stdio: 'inherit' });
  const output = (...command) => execFileSync('docker', [...args, ...command], options).trim();
  const services = ['api', 'landing', 'web', 'trainer', 'admin'];
  let validated = false;
  let phaseStarted = performance.now();
  const phase = (name) => {
    const now = performance.now();
    if (ciImages) {
      console.log(
        'CI_REHEARSAL_PHASE ' +
          JSON.stringify({
            phase: name,
            elapsedMs: Math.round(now - phaseStarted),
          }),
      );
    }
    phaseStarted = now;
  };
  try {
    const config = JSON.parse(output('--profile', 'ops', 'config', '--format', 'json'));
    assert.equal(config.name, project);
    assert.equal(config.networks.default.internal, true);
    for (const [name, service] of Object.entries(config.services)) {
      assert.ok(!service.ports?.length, name + ' publishes a port');
      assert.ok(!service.container_name, name + ' uses a fixed container name');
      for (const v of service.volumes ?? []) {
        if (v.type !== 'bind') continue;
        const permitted =
          (name === 'api' && v.source === mail.cert && v.target === '/run/rehearsal-smtp.crt') ||
          (name === 'mailpit' &&
            ((v.source === mail.cert && v.target === '/certs/smtp.crt') ||
              (v.source === mail.key && v.target === '/certs/smtp.key')));
        assert.ok(permitted && v.read_only === true, name + ' has an unexpected host bind mount');
      }
    }
    for (const volume of Object.values(config.volumes)) {
      assert.ok(
        !volume.external && volume.name.startsWith(project + '_'),
        'Unexpected external volume',
      );
    }
    assert.equal(config.services.api.environment.DATABASE_URL, values.DATABASE_URL);
    assert.equal(config.services.migrate.environment.DATABASE_URL, values.DATABASE_URL);
    assert.equal(config.services.api.environment.REDIS_URL, values.REDIS_URL);
    assert.equal(config.services.api.environment.SMTP_URL, values.SMTP_URL);
    assert.deepEqual(config.services.migrate.profiles, ['ops']);
    for (const service of imageServices) {
      assert.equal(config.services[service].image, expectedImages[service]);
      if (signedImages) {
        assert.match(
          expectedImages[service],
          /^ghcr\.io\/[a-z0-9_.-]+\/[a-z0-9_.-]+@sha256:[a-f0-9]{64}$/,
        );
        assert.ok(!config.services[service].build, 'Signed service cannot rebuild');
      }
    }
    validated = true;
    phase('validate-compose');
    if (ciImages) {
      // Use immutable image IDs from this checkout; retag only into the random
      // disposable project. Never remove the original CI image tags.
      for (const [service, id] of Object.entries(ciImages)) {
        execFileSync('docker', ['image', 'tag', id, expectedImages[service]], options);
      }
      compose(
        '--profile',
        'ops',
        'build',
        ...imageServices.filter((service) => !Object.hasOwn(ciImages, service)),
      );
      for (const [service, id] of Object.entries(ciImages)) {
        const actual = execFileSync(
          'docker',
          ['image', 'inspect', expectedImages[service], '--format', '{{.Id}}'],
          options,
        ).trim();
        assert.equal(actual, id, 'Rehearsal image identity changed');
      }
      console.log('Reused two exact-SHA API CI images; built four frontend images.');
    } else if (!signedImages) compose('--profile', 'ops', 'build', ...imageServices);
    phase('build-images');
    if (smokeCiFrontends) {
      smokeCiFrontendImages({
        root,
        config,
        expectedImages,
        inspect: (tag) =>
          execFileSync('docker', ['image', 'inspect', tag, '--format', '{{.Id}}'], options).trim(),
        smoke: (script, id) =>
          execFileSync(process.execPath, [script, id], { ...options, stdio: 'inherit' }),
      });
      phase('frontend-smokes');
    }
    try {
      compose('up', '-d', '--wait', '--wait-timeout', '120', 'postgres', 'redis', 'mailpit');
    } catch (error) {
      reportRehearsalStartupFailure({
        read: (...command) =>
          execFileSync('docker', [...args, ...command], {
            ...options,
            timeout: 10_000,
            maxBuffer: 256 * 1024,
            stdio: ['ignore', 'pipe', 'pipe'],
          }).trim(),
        report: (message) => console.error(message),
        redact: [password, values.JWT_SECRET, values.DATABASE_URL],
      });
      throw error;
    }
    phase('dependency-readiness');
    // Explicit one-shot migration into the new disposable database, never auto-seed.
    compose('--profile', 'ops', 'run', '--rm', '--no-deps', '--pull', 'never', 'migrate');
    phase('migrate');
    compose(
      'up',
      '-d',
      '--no-build',
      ...(ciImages ? ['--pull', 'never'] : []),
      '--wait',
      '--wait-timeout',
      '180',
      ...services,
    );
    phase('application-readiness');
    const probe = (service, code) => compose('exec', '-T', service, 'node', '-e', code);
    probe(
      'api',
      "fetch('http://127.0.0.1:3000/health/ready').then(async r=>{if(r.status!==200||(await r.json()).status!=='ok')process.exit(1)})",
    );
    for (const [service, path] of [
      ['landing', '/uk'],
      ['web', '/login'],
      ['trainer', '/login'],
      ['admin', '/sign-in'],
    ]) {
      probe(
        service,
        "const assert=require('node:assert/strict');(async()=>{const r=await fetch('http://127.0.0.1:3000" +
          path +
          "');assert.equal(r.status,200);assert.ok((await r.text()).includes('<html'));assert.notEqual(process.getuid(),0)})().catch(e=>{console.error(e);process.exit(1)})",
      );
      if (service !== 'landing')
        probe(
          service,
          "const assert=require('node:assert/strict');(async()=>{const r=await fetch('http://127.0.0.1:3000/backend/health/ready');assert.equal(r.status,200);assert.equal((await r.json()).status,'ok')})().catch(e=>{console.error(e);process.exit(1)})",
        );
    }
    probeConnectionBudget({ project, output, config });
    probeStagingMail(compose);
    phase('application-and-mail-probes');
    await probeStagingEdge({ project, directory, compose, output, options, loadProfile });
    phase('edge-probes');
    await probeFullStackReplicas({ project, directory, compose, output, options });
    phase('replica-probes');
    await probeFullStackRecovery({ project, directory, compose, output, options });
    phase('recovery-probes');
    console.log(
      'Full-stack rehearsal PASS: five apps, disposable migrations, PostgreSQL/Redis readiness, three real API rewrites.',
    );
  } finally {
    try {
      if (validated) {
        // Only the random validated project is removed; never touch dev/production.
        compose('--profile', 'ops', 'down', '--volumes', '--remove-orphans');
        if (!signedImages)
          for (const service of imageServices)
            spawnSync('docker', ['image', 'rm', project + '-' + service + ':local'], {
              ...options,
              stdio: 'ignore',
            });
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
      phase('cleanup');
    }
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (
    process.argv.length !== 2 &&
    !(process.argv.length === 3 && ['--load', '--reuse-ci-api'].includes(process.argv[2]))
  )
    throw new Error('No direct digest overrides allowed');
  const reuseCiApi = process.argv[2] === '--reuse-ci-api';
  const frontendMode = process.env.CI_REUSE_FRONTEND_SMOKES;
  if (reuseCiApi)
    assert.ok(['true', 'false'].includes(frontendMode), 'Missing CI frontend reuse decision');
  await runFullStackRehearsal({
    smokeCiFrontends: reuseCiApi && frontendMode === 'true',
    loadProfile: process.argv[2] === '--load',
    reuseCiApi,
  });
}
