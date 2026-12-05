import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import {
  rehearseRollback,
  runRollbackRehearsal,
  validateRollbackRequest,
} from './staging-integrated-rollback.mjs';
import { components } from './full-stack-release.mjs';

const env = {
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REPOSITORY: 'sauron9521/gym-platform',
  GITHUB_REF: 'refs/heads/main',
  RUNNER_ENVIRONMENT: 'github-hosted',
  GITHUB_WORKFLOW_REF:
    'sauron9521/gym-platform/.github/workflows/staging-integrated-rollback.yml@refs/heads/main',
  CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_SIGNED_FULL_STACK_ROLLBACK',
  PREVIOUS_SOURCE_SHA: 'a'.repeat(40),
  PREVIOUS_RELEASE_RUN_ID: '123',
  PREVIOUS_PUBLISH_SHA: 'c'.repeat(40),
  PREVIOUS_PUBLISH_RUN_ID: '456',
  TARGET_SOURCE_SHA: 'b'.repeat(40),
  TARGET_RELEASE_RUN_ID: '789',
  TARGET_PUBLISH_SHA: 'd'.repeat(40),
  TARGET_PUBLISH_RUN_ID: '987',
};
const refs = (offset) =>
  Object.fromEntries(
    components.map((c, i) => [
      c,
      'ghcr.io/sauron9521/gym-platform-full-stack-' +
        c +
        '@sha256:' +
        (offset + i).toString(16).repeat(64),
    ]),
  );
const project = 'ovranto-integrated-' + 'a'.repeat(16);
const runtime = ['api', 'landing', 'web', 'trainer', 'admin'];
const dependencies = ['postgres', 'redis', 'mailpit'];
const mapping = {
  api: 'runtime',
  migrate: 'migrate',
  landing: 'landing',
  web: 'web',
  trainer: 'trainer',
  admin: 'admin',
};
const userId = '12345678-1234-4234-8234-123456789abc';

function fixture(failure) {
  const events = [],
    running = new Map();
  let email,
    weight = 0,
    sequence = 0,
    migrated = false,
    snapshotCount = 0;
  const record = (event) => {
    events.push(event);
    if (failure === event) throw Error('Synthetic stage failure');
  };
  const makeContext = (phase, images) => {
    const model = {
      name: project,
      services: {
        ...Object.fromEntries(Object.entries(mapping).map(([s, c]) => [s, { image: images[c] }])),
        ...Object.fromEntries(dependencies.map((s) => [s, { image: 'pinned-' + s }])),
      },
    };
    const compose = (...args) => {
      if (args[0] === 'config') return JSON.stringify(model);
      if (args[0] === 'up') {
        const replace = args.includes('--force-recreate');
        assert.deepEqual(args.slice(0, 8), [
          'up',
          '-d',
          '--no-build',
          '--pull',
          'never',
          '--wait',
          '--wait-timeout',
          '90',
        ]);
        const services = args.slice(replace ? 10 : 8);
        if (replace) assert.deepEqual(args.slice(8, 10), ['--no-deps', '--force-recreate']);
        assert.deepEqual(services, services[0] === 'postgres' ? dependencies : runtime);
        record(phase + ':up:' + services[0]);
        for (const s of services) running.set(s, model.services[s].image);
        return '';
      }
      if (args[0] === 'run') {
        assert.deepEqual(args, ['run', '--rm', '--no-deps', '--pull', 'never', 'migrate']);
        record(phase + ':migration');
        if (phase === 'target') {
          assert.equal(running.get('api'), refs(1).runtime);
          migrated = true;
        }
        return '';
      }
      if (args[0] === 'ps') {
        assert.ok(running.has(args[2]));
        return (dependencies.concat(runtime).indexOf(args[2]) + 1).toString(16).repeat(64);
      }
      if (args[0] === 'exec') {
        assert.equal(running.get(args[2]), model.services[args[2]].image);
        if (args[2] === 'api' && args[4] === '--input-type=module') record(phase + ':smtp');
        return '';
      }
      assert.deepEqual(args, ['down', '--volumes', '--remove-orphans']);
      record('cleanup');
      return '';
    };
    return {
      model,
      compose,
      validate: () => {},
      dependencyImages: dependencies.map((s) => 'pinned-' + s),
      docker: (...args) => {
        if (args[0] === 'pull') {
          assert.deepEqual(args.slice(0, 3), ['pull', '--platform', 'linux/amd64']);
          return '';
        }
        assert.equal(args[0], 'inspect');
        const s = dependencies.concat(runtime)[parseInt(args[1][0], 16) - 1];
        return JSON.stringify([
          {
            Config: {
              Labels: { 'com.docker.compose.project': project, 'com.docker.compose.service': s },
              Image: running.get(s),
            },
            State: { Running: true },
          },
        ]);
      },
    };
  };
  const previous = makeContext('previous', refs(1)),
    target = makeContext('target', refs(7));
  const profile = () => ({ id: userId, email, profile: { firstName: 'StagingTest', weight } });
  const makeHttp = (get) => async (method, path, body, bearer) => {
    const phase = get() === previous ? 'previous' : 'target';
    assert.equal(running.get('api'), get().model.services.api.image);
    if (path === '/auth/register') {
      email = body.email;
      return {
        status: 201,
        body: { id: userId, email, verificationEmailStatus: 'RETRY_REQUIRED' },
        headers: new Headers({ 'cache-control': 'no-store', 'set-cookie': '__Host-sid=synthetic' }),
      };
    }
    if (path === '/auth/login') return { status: 200, body: { mfaRequired: false } };
    if (path === '/auth/token' || path === '/auth/token/refresh') {
      if (path.endsWith('/refresh')) {
        assert.equal(body.refreshToken, 'refresh-' + sequence + 'x'.repeat(30));
        record(phase + ':refresh');
      }
      sequence++;
      return {
        status: 200,
        body: {
          accessToken: 'access-' + sequence + 'x'.repeat(30),
          refreshToken: 'refresh-' + sequence + 'x'.repeat(30),
        },
      };
    }
    assert.equal(path, '/users/me');
    if (!bearer) return { status: 401, body: {} };
    assert.equal(bearer, 'access-' + sequence + 'x'.repeat(30));
    if (method === 'PATCH') {
      record(phase + ':write');
      weight = body.weight;
    }
    return { status: 200, body: profile() };
  };
  const baselineLedger = [
    { name: 'baseline', checksum: 'a'.repeat(64), finished: true, rolledBack: false },
  ];
  const snapshot = () => {
    snapshotCount++;
    return {
      resources: {
        ids: { postgres: 'a'.repeat(64), redis: 'b'.repeat(64), mailpit: 'c'.repeat(64) },
        volumes: Object.fromEntries(
          ['avatars', 'staging-db', 'staging-redis'].map((s) => [s, project + '_' + s]),
        ),
      },
      row: 'd'.repeat(64),
      redisValue: 'd'.repeat(64),
      avatarHash: 'e'.repeat(64),
      ttl: 3600 - snapshotCount,
      ledger: migrated
        ? [
            ...baselineLedger,
            { name: 'expand', checksum: 'b'.repeat(64), finished: true, rolledBack: false },
          ]
        : baselineLedger,
      fingerprint: (migrated ? 'f' : 'a').repeat(64),
    };
  };
  const makeProbe = () => ({
    seed: () => {
      record('seed');
      return snapshot();
    },
    backup: () => ({ verify: () => record('backup') }),
    read: () => {
      record('state');
      const s = snapshot();
      if (failure === 'state-drift' && snapshotCount === 3) s.row = 'f'.repeat(64);
      return s;
    },
  });
  return {
    previous,
    target,
    events,
    run: () => rehearseRollback(previous, target, makeProbe, makeHttp),
  };
}

test('manual hosted workflow and explicit confirmation gate verification', async () => {
  for (const change of [
    { GITHUB_ACTIONS: 'false' },
    { GITHUB_EVENT_NAME: 'push' },
    { RUNNER_ENVIRONMENT: 'self-hosted' },
    { GITHUB_WORKFLOW_REF: 'other' },
    { CONFIRM_ROLLBACK_REHEARSAL: 'NO_ROLLBACK_REHEARSAL' },
  ]) {
    let called = false;
    await assert.rejects(
      runRollbackRehearsal({ ...env, ...change }, () => {
        called = true;
      }),
    );
    assert.equal(called, false);
  }
});
test('cross-era rollback binds the renamed workflow, stable ID and explicit confirmation', async () => {
  const canonical = {
    ...env,
    GITHUB_REPOSITORY: 'sauron9521/ovranto',
    GITHUB_REPOSITORY_ID: '1455816474',
    GITHUB_WORKFLOW_REF: env.GITHUB_WORKFLOW_REF.replace('gym-platform', 'ovranto'),
    CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_CROSS_ERA_FULL_STACK_ROLLBACK',
  };
  const request = validateRollbackRequest(canonical);
  assert.equal(request.previous.artifactRepository, env.GITHUB_REPOSITORY);
  assert.equal(request.target.artifactRepository, canonical.GITHUB_REPOSITORY);
  for (const invalid of [
    { GITHUB_REPOSITORY_ID: '1' },
    { GITHUB_WORKFLOW_REF: env.GITHUB_WORKFLOW_REF },
    { CONFIRM_ROLLBACK_REHEARSAL: env.CONFIRM_ROLLBACK_REHEARSAL },
    { TARGET_PUBLISH_RUN_ID: env.PREVIOUS_PUBLISH_RUN_ID },
  ]) {
    assert.throws(() => validateRollbackRequest({ ...canonical, ...invalid }));
  }
  const target = refs(7);
  for (const component of components) {
    target[component] = target[component].replace('gym-platform', 'ovranto');
  }
  let rehearsed = false;
  await runRollbackRehearsal(
    canonical,
    async () => ({ previous: { images: refs(1) }, target: { images: target } }),
    async (images, use, targetRepository, previousRepository) => {
      assert.equal(previousRepository, env.GITHUB_REPOSITORY);
      assert.deepEqual(images, refs(1));
      assert.equal(targetRepository, canonical.GITHUB_REPOSITORY);
      await use({
        renderAlternate: (images) => {
          assert.deepEqual(images, target);
          return {};
        },
      });
    },
    async () => {
      rehearsed = true;
    },
  );
  assert.equal(rehearsed, true);
});

test('both verified models are obtained before runtime execution', async () => {
  const f = fixture();
  const events = [];
  await runRollbackRehearsal(
    env,
    async () => {
      events.push('verify');
      return { previous: { images: refs(1) }, target: { images: refs(7) } };
    },
    async (images, use) => {
      assert.deepEqual(images, refs(1));
      events.push('model');
      await use({
        ...f.previous,
        renderAlternate: (images) => {
          assert.deepEqual(images, refs(7));
          events.push('alternate');
          return f.target;
        },
      });
    },
    async (p, t) => {
      assert.deepEqual(t.model, f.target.model);
      events.push('runtime');
    },
  );
  assert.deepEqual(events, ['verify', 'model', 'alternate', 'runtime']);
});
test('actual orchestrator keeps dependencies and applies only two migrations, preserves target write after runtime rollback', async () => {
  const f = fixture();
  await f.run();
  assert.deepEqual(
    f.events.filter((s) => /:up:|:migration|:write|:refresh|cleanup/.test(s)),
    [
      'previous:up:postgres',
      'previous:migration',
      'previous:up:api',
      'previous:write',
      'previous:refresh',
      'target:migration',
      'previous:refresh',
      'target:up:api',
      'target:refresh',
      'target:write',
      'previous:up:api',
      'previous:refresh',
      'cleanup',
    ],
  );
});
test.each([
  'previous:migration',
  'target:migration',
  'target:up:api',
  'target:write',
  'state-drift',
])('failure %s blocks later runtime rollback and cleans only fixture', async (failure) => {
  const f = fixture(failure);
  await assert.rejects(f.run());
  assert.equal(f.events.at(-1), 'cleanup');
  assert.equal(
    f.events.filter((s) => s === 'previous:up:api').length,
    failure === 'previous:migration' ? 0 : 1,
  );
});
test('alternate state/config drift is rejected before service startup', async () => {
  const f = fixture();
  f.target.model.services.postgres.image = 'other';
  await assert.rejects(f.run());
  assert.deepEqual(f.events, []);
});
test('workflow manual, hosted, read-only rehearsal and separate evidence signer', () => {
  const wf = readFileSync(
    new URL('../.github/workflows/staging-integrated-rollback.yml', import.meta.url),
    'utf8',
  );
  assert.match(wf, /^on:\n  workflow_dispatch:/m);
  assert.match(wf, /default: NO_ROLLBACK_REHEARSAL/);
  assert.match(wf, /runs-on: ubuntu-latest/);
  assert.match(wf, /attestations: read/);
  const [rehearsal, signer] = wf.split('  attest-evidence:');
  assert.doesNotMatch(
    rehearsal,
    /packages: write|id-token: write|attestations: write|self-hosted|docker push/,
  );
  assert.match(signer, /needs: staging/);
  assert.match(signer, /id-token: write/);
  assert.match(signer, /attestations: write/);
  assert.doesNotMatch(signer, /packages: write|self-hosted|docker push/);
});

test('canonical rollback is separately authorized and renders two canonical image sets', async () => {
  const canonical = {
    ...env,
    GITHUB_REPOSITORY: 'sauron9521/ovranto',
    GITHUB_REPOSITORY_ID: '1455816474',
    GITHUB_WORKFLOW_REF: env.GITHUB_WORKFLOW_REF.replace('gym-platform', 'ovranto'),
    CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_CANONICAL_FULL_STACK_ROLLBACK',
  };
  const request = validateRollbackRequest(canonical);
  assert.equal(request.previous.artifactRepository, canonical.GITHUB_REPOSITORY);
  assert.equal(request.target.artifactRepository, canonical.GITHUB_REPOSITORY);
  assert.throws(() => validateRollbackRequest({ ...canonical, GITHUB_REPOSITORY_ID: '1' }));
  assert.throws(() =>
    validateRollbackRequest({
      ...env,
      CONFIRM_ROLLBACK_REHEARSAL: canonical.CONFIRM_ROLLBACK_REHEARSAL,
    }),
  );
  assert.throws(() =>
    validateRollbackRequest({
      ...canonical,
      TARGET_RELEASE_RUN_ID: canonical.PREVIOUS_RELEASE_RUN_ID,
    }),
  );
  const canonicalRefs = (offset) =>
    Object.fromEntries(
      Object.entries(refs(offset)).map(([key, ref]) => [
        key,
        ref.replace('gym-platform', 'ovranto'),
      ]),
    );
  const previous = canonicalRefs(1),
    target = canonicalRefs(7);
  let rehearsed = false;
  await runRollbackRehearsal(
    canonical,
    async () => ({ previous: { images: previous }, target: { images: target } }),
    async (images, use, repository, previousRepository) => {
      assert.equal(previousRepository, canonical.GITHUB_REPOSITORY);
      assert.deepEqual(images, previous);
      assert.equal(repository, canonical.GITHUB_REPOSITORY);
      await use({
        renderAlternate: (images) => {
          assert.deepEqual(images, target);
          return {};
        },
      });
    },
    async () => {
      rehearsed = true;
    },
  );
  assert.ok(rehearsed);
});
