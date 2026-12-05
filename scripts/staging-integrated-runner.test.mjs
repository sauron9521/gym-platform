import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { validateIntegratedRequest, runIntegratedRehearsal } from './staging-integrated-runner.mjs';
import { components } from './full-stack-release.mjs';

const env = {
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REPOSITORY: 'sauron9521/gym-platform',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_WORKFLOW_REF:
    'sauron9521/gym-platform/.github/workflows/staging-integrated.yml@refs/heads/main',
  RUNNER_ENVIRONMENT: 'github-hosted',
  CONFIRM_INTEGRATED: 'RUN_SIGNED_INTEGRATED_REHEARSAL',
  SOURCE_SHA: 'a'.repeat(40),
  RELEASE_RUN_ID: '123',
  PUBLISH_SHA: 'b'.repeat(40),
  PUBLISH_RUN_ID: '456',
};
const images = Object.fromEntries(
  components.map((name, i) => [
    name,
    {
      ref:
        'ghcr.io/sauron9521/gym-platform-full-stack-' +
        name +
        '@sha256:' +
        String(i + 1).repeat(64),
    },
  ]),
);
const dependencies = ['fixture-postgres', 'fixture-redis', 'fixture-mail'];
const model = { name: 'ovranto-integrated-fixture' };
function fixture(failure) {
  const events = [];
  const record = (stage) => {
    events.push(stage);
    if (failure === stage) throw new Error('Synthetic failure: ' + stage);
  };
  const verify = async (request) => {
    assert.equal(request.CONFIRM_STAGING, 'RUN_SIGNED_FULL_STACK_REHEARSAL');
    record('verify');
    return { receipt: { images } };
  };
  const compose = (...args) => {
    if (args[0] === 'config') {
      assert.deepEqual(args, ['config', '--format', 'json']);
      record('config');
      return JSON.stringify(failure === 'changed-model' ? { name: 'different' } : model);
    }
    if (args[0] === 'up') {
      const services = args.slice(8);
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
      if (services[0] === 'postgres') {
        assert.deepEqual(services, ['postgres', 'redis', 'mailpit']);
        record('dependencies');
      } else if (services[0] === 'api') {
        assert.deepEqual(services, ['api']);
        record('api');
      } else {
        assert.deepEqual(services, ['landing', 'web', 'trainer', 'admin']);
        record('web');
      }
      return '';
    }
    if (args[0] === 'run') {
      assert.deepEqual(args, ['run', '--rm', '--no-deps', '--pull', 'never', 'migrate']);
      record('migration');
      return '';
    }
    if (args[0] === 'exec') {
      assert.deepEqual(args.slice(0, 2), ['exec', '-T']);
      assert.equal(args[3], 'node');
      if (args[2] === 'api') {
        if (args[4] === '--input-type=module') {
          assert.match(args.at(-1), /createMailOptions/);
          record('smtp');
        } else {
          assert.match(args.at(-1), /health\/ready/);
          record('ready');
        }
      } else record('probe:' + args[2]);
      return '';
    }
    assert.deepEqual(args, ['down', '--volumes', '--remove-orphans']);
    record('cleanup');
    return '';
  };
  const withModel = async (refs, callback) => {
    assert.deepEqual(refs, Object.fromEntries(Object.entries(images).map(([k, v]) => [k, v.ref])));
    record('model');
    await callback({
      compose,
      model,
      dependencyImages: dependencies,
      validate: () => record('validate'),
      docker: (...args) => {
        assert.deepEqual(args.slice(0, 3), ['pull', '--platform', 'linux/amd64']);
        assert.ok(dependencies.includes(args[3]));
        record('pull:' + args[3]);
      },
    });
  };
  return { events, run: (request = env) => runIntegratedRehearsal(request, verify, withModel) };
}
const beforeStart = [
  'verify',
  'model',
  'config',
  'validate',
  ...dependencies.map((d) => 'pull:' + d),
];
const success = [
  ...beforeStart,
  'dependencies',
  'migration',
  'api',
  'ready',
  'smtp',
  'web',
  'probe:landing',
  'probe:web',
  'probe:web',
  'probe:trainer',
  'probe:trainer',
  'probe:admin',
  'probe:admin',
  'cleanup',
];

test('requires explicit hosted main workflow dispatch confirmation before verification', async () => {
  assert.equal(validateIntegratedRequest(env).SOURCE_SHA, env.SOURCE_SHA);
  for (const change of [
    { CONFIRM_INTEGRATED: 'NO_INTEGRATED_RUN' },
    { RUNNER_ENVIRONMENT: 'self-hosted' },
    { GITHUB_REF: 'refs/heads/feature' },
    { GITHUB_EVENT_NAME: 'push' },
    { GITHUB_WORKFLOW_REF: 'other' },
    { GITHUB_ACTIONS: 'false' },
    { GITHUB_REPOSITORY: 'other/repo' },
    { SOURCE_SHA: 'latest' },
    { PUBLISH_RUN_ID: '123' },
  ]) {
    const f = fixture();
    await assert.rejects(f.run({ ...env, ...change }));
    assert.deepEqual(f.events, []);
  }
});
test('verified release, model, healthy dependencies, explicit migration, API, SMTPS and web in exact order', async () => {
  const f = fixture();
  await f.run();
  assert.deepEqual(f.events, success);
});
test.each(['verify', 'model', 'config', 'validate', 'changed-model', 'pull:fixture-redis'])(
  'failure %s stops before dependency startup',
  async (failure) => {
    const f = fixture(failure);
    await assert.rejects(f.run());
    assert.ok(!f.events.includes('dependencies'));
    assert.ok(!f.events.includes('cleanup'));
  },
);
test.each(['dependencies', 'migration', 'api', 'ready', 'smtp', 'web', 'probe:landing'])(
  'failure %s stops activation and cleans only the fixture',
  async (failure) => {
    const f = fixture(failure);
    await assert.rejects(f.run());
    assert.deepEqual(f.events, [...success.slice(0, success.indexOf(failure) + 1), 'cleanup']);
  },
);
test('cleanup failure cannot report a successful run', async () => {
  const f = fixture('cleanup');
  await assert.rejects(f.run());
  assert.deepEqual(f.events, success);
});
test('new workflow is manual, read-only and hosted; previous workflow is retained', () => {
  const wf = readFileSync(
    new URL('../.github/workflows/staging-integrated.yml', import.meta.url),
    'utf8',
  );
  assert.match(wf, /^on:\n  workflow_dispatch:/m);
  assert.match(wf, /default: NO_INTEGRATED_RUN/);
  const reusable = readFileSync(
    new URL('../.github/workflows/reusable-staging-rehearsal.yml', import.meta.url),
    'utf8',
  );
  assert.match(reusable, /runs-on: ubuntu-latest/);
  assert.match(wf, /mode: integrated/);
  assert.match(wf, /uses: \.\/\.github\/workflows\/reusable-staging-rehearsal.yml/);
  assert.match(wf, /attestations: read/);
  assert.match(wf, /packages: read/);
  assert.doesNotMatch(
    wf,
    /packages: write|id-token: write|environment: production|docker push|self-hosted/,
  );
  assert.match(reusable, /node scripts\/staging-integrated-runner.mjs/);
});
