// Shared disposable integration model; CLI remains render-only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { makeFixtureEnv } from './staging-env-fixture.mjs';
import { readPrivateStagingEnv } from './staging-env-preflight.mjs';
import { createMailOverlay } from './full-stack-staging-mail.mjs';
import { identity, targets } from './full-stack-release.mjs';
import { legacyRepository, canonicalRepository } from './repository-identity.mjs';
import {
  fullStackServices,
  validateFullStackDigests,
  identifyFullStackDigests,
  validateForwardDigestPair,
} from './full-stack-digest-identity.mjs';
import { validateStagingDigestModel } from './staging-digest-fixture.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const directoryPrefix = 'infra/docker/';
const appFiles = ['compose.prod.yaml', 'compose.full-stack.yaml', 'compose.staging.candidate.yaml'];
const stateFile = 'compose.staging.stateful.yaml';
const mailFile = 'compose.staging.mail.yaml';
const integrationFile = 'compose.staging.integration.yaml';
const dependencies = {
  postgres:
    'postgres:17-alpine@sha256:526f86d93c6ea08fd3f1fe5605650cacc781b2c6013169a0ad8f42c7d3d84f32',
  redis: 'redis:8-alpine@sha256:7958cfbb9d152f87dadfbc89f1b0b15938f0b81ff8982feb327476f4911935c3',
  mailpit:
    'axllent/mailpit@sha256:23a2ef85bc50853ab3093645d1d64679afd8887e89da5e48a88940c172591a4e',
};
const webServices = ['landing', 'web', 'trainer', 'admin'];

function checkDependencies(service, names) {
  assert.deepEqual(Object.keys(service.depends_on ?? {}).sort(), [...names].sort());
  for (const dependency of Object.values(service.depends_on ?? {})) {
    assert.equal(dependency.condition, 'service_healthy');
    assert.equal(dependency.required, true);
    assert.ok(!dependency.restart);
  }
}

export function checkIntegration(model, baseline, state, mail, project, values, cert) {
  assert.equal(model.name, project);
  assert.deepEqual(
    Object.keys(model.services).sort(),
    [...Object.keys(baseline.services), ...Object.keys(dependencies)].sort(),
  );
  assert.deepEqual(Object.keys(model.networks), ['default']);
  assert.equal(model.networks.default.internal, true);
  assert.equal(model.networks.default.name, project + '_default');
  assert.ok(!model.networks.default.external);
  assert.deepEqual(model.volumes, { ...baseline.volumes, ...state.volumes });
  for (const [key, volume] of Object.entries(model.volumes)) {
    assert.equal(volume.name, project + '_' + key);
    assert.ok(!volume.external);
  }
  for (const [name, service] of Object.entries(model.services)) {
    assert.ok(!service.ports?.length && !service.build && !service.privileged);
    assert.ok(!service.container_name && !service.network_mode);
    assert.equal(service.pull_policy, 'never');
    assert.equal(service.restart, 'no');
    assert.deepEqual(Object.keys(service.networks), ['default']);
    if (Object.hasOwn(dependencies, name)) {
      assert.equal(service.image, dependencies[name]);
      assert.deepEqual(service, (name === 'mailpit' ? mail : state).services[name]);
    }
  }
  // Compare every application service against the already validated digest model,
  // allowing only the intended integration-specific changes.
  for (const [name, original] of Object.entries(baseline.services)) {
    const actual = structuredClone(model.services[name]);
    if (name !== 'migrate') {
      delete actual.ports;
      if (original.ports) actual.ports = original.ports;
      actual.restart = original.restart;
    }
    if (name === 'api') {
      checkDependencies(actual, ['postgres', 'redis', 'mailpit']);
      delete actual.depends_on;
      assert.equal(actual.environment.NODE_EXTRA_CA_CERTS, '/run/staging-smtp.crt');
      delete actual.environment.NODE_EXTRA_CA_CERTS;
      const mounts = actual.volumes.filter((v) => v.type === 'bind');
      assert.equal(mounts.length, 1);
      assert.equal(mounts[0].source, cert);
      assert.equal(mounts[0].target, '/run/staging-smtp.crt');
      assert.equal(mounts[0].read_only, true);
      assert.equal(mounts[0].bind.create_host_path, false);
      actual.volumes = actual.volumes.filter((v) => v.type !== 'bind');
    }
    if (name === 'migrate') {
      checkDependencies(actual, ['postgres']);
      delete actual.depends_on;
    }
    assert.deepEqual(actual, original);
  }
  for (const name of ['web', 'trainer', 'admin']) checkDependencies(model.services[name], ['api']);
  checkDependencies(model.services.landing, []);
  // A regular API start must never trigger migration as a dependency.
  for (const name of ['api', ...webServices])
    assert.ok(!Object.hasOwn(model.services[name].depends_on ?? {}, 'migrate'));
  assert.equal(
    model.services.postgres.environment.STAGING_DB_PASSWORD,
    new URL(values.DATABASE_URL).password,
  );
  assert.equal(model.services.redis.environment.REDISCLI_AUTH, new URL(values.REDIS_URL).password);
}

// The alternate model must differ only in the six immutable application image refs.
export function validateImageOnlyChange(previous, target, refs) {
  const normalized = structuredClone(target);
  const mapping = fullStackServices;
  const previousRefs = Object.fromEntries(
    Object.entries(mapping).map(([service, component]) => [
      component,
      previous.services[service].image,
    ]),
  );
  validateForwardDigestPair(previousRefs, refs);
  for (const [service, component] of Object.entries(mapping)) {
    assert.equal(normalized.services[service].image, refs[component]);
    assert.notEqual(previous.services[service].image, refs[component]);
    normalized.services[service].image = previous.services[service].image;
  }
  assert.deepEqual(normalized, previous);
}

export async function withStagingIntegration(
  images,
  useModel,
  targetRepository = legacyRepository,
  previousRepository = legacyRepository,
) {
  assert.ok([legacyRepository, canonicalRepository].includes(targetRepository));
  assert.ok([legacyRepository, canonicalRepository].includes(previousRepository));
  assert.ok(previousRepository !== canonicalRepository || targetRepository === canonicalRepository);
  validateFullStackDigests(images, previousRepository);
  return withIntegrationModel(images, useModel, false, targetRepository);
}

async function withIntegrationModel(images, useModel, renderOnly, targetRepository) {
  identifyFullStackDigests(images);
  const directory = await mkdtemp(join(tmpdir(), 'ovranto-integrated-'));
  try {
    const path = join(directory, '.env.staging');
    await writeFile(path, await makeFixtureEnv(), { mode: 0o600, flag: 'wx' });
    const values = await readPrivateStagingEnv(directory);
    const { cert, key } = createMailOverlay(directory);
    const acl = join(directory, 'users.acl');
    const redisPassword = new URL(values.REDIS_URL).password;
    await writeFile(
      acl,
      'user default on resetpass #' +
        createHash('sha256').update(redisPassword).digest('hex') +
        ' ~* &* +@all -@dangerous\n',
      { mode: 0o444, flag: 'wx' },
    );
    await chmod(key, 0o444);
    await writeFile(
      join(directory, 'smtp.auth'),
      'staging:' + new URL(values.SMTP_URL).password + '\n',
      { mode: 0o444, flag: 'wx' },
    );
    const project = 'ovranto-integrated-' + randomBytes(8).toString('hex');
    const env = {
      PATH: process.env.PATH,
      HOME: directory,
      LANG: 'C',
      STAGING_BOOTSTRAP_PASSWORD: randomBytes(32).toString('hex'),
      STAGING_DB_PASSWORD: new URL(values.DATABASE_URL).password,
      STAGING_REDIS_PASSWORD: redisPassword,
      STAGING_REDIS_ACL_FILE: acl,
      STAGING_MAIL_DIR: directory,
      ...Object.fromEntries(
        Object.entries(images).map(([component, ref]) => [
          'STAGING_' + component.toUpperCase() + '_IMAGE',
          ref,
        ]),
      ),
    };
    const composeArgs = (files, profiles) => [
      'compose',
      '--project-name',
      project,
      '--env-file',
      path,
      ...files.flatMap((file) => ['-f', directoryPrefix + file]),
      ...profiles.flatMap((profile) => ['--profile', profile]),
    ];
    const execute = (environment, ...args) => {
      if (renderOnly) {
        assert.equal(args[0], 'compose');
        assert.deepEqual(args.slice(-3), ['config', '--format', 'json']);
      }
      return execFileSync('docker', args, {
        cwd: root,
        env: environment,
        encoding: 'utf8',
        timeout: 180_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    };
    const files = [...appFiles, stateFile, mailFile, integrationFile];
    const profiles = ['staging-candidate', 'ops', 'stateful-candidate', 'mail-candidate'];
    function variant(refs) {
      const { repository } = identifyFullStackDigests(refs);
      const environment = {
        ...env,
        ...Object.fromEntries(
          Object.entries(refs).map(([component, ref]) => [
            'STAGING_' + component.toUpperCase() + '_IMAGE',
            ref,
          ]),
        ),
      };
      const docker = (...args) => execute(environment, ...args);
      const render = (selected, enabled) =>
        JSON.parse(docker(...composeArgs(selected, enabled), 'config', '--format', 'json'));
      const compose = (...args) => docker(...composeArgs(files, profiles), ...args);
      const baseline = render(appFiles, ['staging-candidate', 'ops']);
      validateStagingDigestModel(baseline, project, refs, values, repository);
      const state = render([stateFile], ['stateful-candidate']);
      const mail = render([mailFile], ['mail-candidate']);
      const model = render(files, profiles);
      const validate = (candidate) =>
        checkIntegration(candidate, baseline, state, mail, project, values, cert);
      validate(model);
      return { compose, docker, model, dependencyImages: Object.values(dependencies), validate };
    }
    const initial = variant(images);
    return await useModel({
      ...initial,
      renderAlternate: (refs) => {
        validateFullStackDigests(refs, targetRepository);
        const alternate = variant(refs);
        validateImageOnlyChange(initial.model, alternate.model, refs);
        return alternate;
      },
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function verifyFixture(repository, targetRepository) {
  const images = Object.fromEntries(
    Object.entries(targets(identity(repository, 'a'.repeat(40), '1'))).map(
      ([component, tag], i) => [
        component,
        tag.split(':')[0] + '@sha256:' + String(i + 1).repeat(64),
      ],
    ),
  );
  await withIntegrationModel(
    images,
    ({ model, validate, renderAlternate, compose, docker }) => {
      assert.throws(() => compose('up'));
      assert.throws(() => docker('pull', images.runtime));
      const alternateRefs = Object.fromEntries(
        Object.entries(images).map(([component, ref], i) => [
          component,
          ref.split('@')[0].replace(repository, targetRepository) +
            '@sha256:' +
            (i + 7).toString(16).repeat(64),
        ]),
      );
      const alternate = renderAlternate(alternateRefs);
      for (const mutate of [
        (refs) => {
          refs.admin = refs.admin.replace(
            targetRepository,
            targetRepository === legacyRepository ? canonicalRepository : legacyRepository,
          );
        },
        (refs) => {
          refs.runtime = refs.runtime.split('@')[0] + '@' + images.runtime.split('@')[1];
        },
        (refs) => {
          refs.admin = 'latest';
        },
      ]) {
        const invalid = structuredClone(alternateRefs);
        mutate(invalid);
        assert.throws(() => renderAlternate(invalid));
      }
      for (const mutate of [
        (m) => {
          m.services.api.environment.JWT_SECRET = 'changed';
        },
        (m) => {
          m.services.postgres.image = 'postgres:latest';
        },
        (m) => {
          m.volumes['staging-db'].name = 'other-db';
        },
        (m) => {
          m.networks.default.name = 'other-network';
        },
      ]) {
        const invalid = structuredClone(alternate.model);
        mutate(invalid);
        assert.throws(() => validateImageOnlyChange(model, invalid, alternateRefs));
      }
      console.log(
        'Two-release Compose render PASS (' +
          repository +
          ' -> ' +
          targetRepository +
          '): only six image references changed; four state/config drift and three digest cases rejected.',
      );

      for (const mutate of [
        (m) => {
          m.services.api.depends_on.migrate = {
            condition: 'service_completed_successfully',
            required: true,
          };
        },
        (m) => {
          delete m.services.api.depends_on.redis;
        },
        (m) => {
          m.services.api.environment.NODE_EXTRA_CA_CERTS = '/wrong.crt';
        },
        (m) => {
          m.services.web.environment.JWT_SECRET = 'synthetic-exposure';
        },
        (m) => {
          m.services.postgres.ports = [{ host_ip: '0.0.0.0', published: '5432', target: 5432 }];
        },
        (m) => {
          m.networks.default.internal = false;
        },
        (m) => {
          m.volumes['staging-db'].external = true;
        },
        (m) => {
          m.services.migrate.build = { context: '.' };
        },
      ]) {
        const invalid = structuredClone(model);
        mutate(invalid);
        assert.throws(() => validate(invalid));
      }
      console.log(
        'Integrated staging model PASS: nine services, healthy dependencies, explicit migration, private CA and no published ports; eight negative cases rejected.',
      );
    },
    true,
    targetRepository,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await verifyFixture(legacyRepository, legacyRepository);
    await verifyFixture(legacyRepository, canonicalRepository);
    await verifyFixture(canonicalRepository, canonicalRepository);
  } catch {
    process.stderr.write('Integrated staging model rejected.\n');
    process.exitCode = 1;
  }
}
