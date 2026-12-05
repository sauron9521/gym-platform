import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, vi } from 'vitest';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const profiles = [
  ['athlete', 'WEB', () => import('../apps/athlete/next.config.ts')],
  ['website', 'LANDING', () => import('../apps/website/next.config.ts')],
  ['trainer', 'TRAINER', () => import('../apps/trainer/next.config.ts')],
  ['admin', 'ADMIN', () => import('../apps/admin/next.config.ts')],
];

for (const [app, old, load] of profiles) {
  const canonical = 'OVRANTO_' + app.toUpperCase() + '_STANDALONE';
  const legacy = 'GYM_' + old + '_STANDALONE';

  test(
    app + ': standalone build supports both flags, exact true and rejects conflicts',
    async () => {
      try {
        for (const [preferred, fallback, enabled] of [
          [undefined, undefined, false],
          ['true', undefined, true],
          [undefined, 'true', true],
          ['true', 'true', true],
          ['false', 'false', false],
          ['TRUE', undefined, false],
          ['', undefined, false],
        ]) {
          vi.stubEnv(canonical, preferred);
          vi.stubEnv(legacy, fallback);
          vi.resetModules();
          const { default: config } = await load();
          assert.equal(config.output, enabled ? 'standalone' : undefined);
          assert.equal(Boolean(config.outputFileTracingRoot), enabled);
        }
        for (const [preferred, fallback] of [
          ['true', 'false'],
          ['false', 'true'],
          ['', 'true'],
        ]) {
          vi.stubEnv(canonical, preferred);
          vi.stubEnv(legacy, fallback);
          vi.resetModules();
          await assert.rejects(load(), /disagree/);
        }
      } finally {
        vi.unstubAllEnvs();
        vi.resetModules();
      }
    },
  );

  test(app + ': canonical build producer and both hashed inputs', () => {
    const docker = read('apps/' + app + '/Dockerfile');
    const turbo = JSON.parse(read('turbo.json'));
    assert.match(docker, new RegExp('ENV ' + canonical + '=true'));
    assert.doesNotMatch(docker, new RegExp(legacy + '='));
    for (const task of ['build', 'typecheck']) {
      assert.ok(turbo.tasks[task].env.includes(canonical));
      assert.ok(turbo.tasks[task].env.includes(legacy));
    }
    const workflow = read('.github/workflows/ci.yml');
    const tag = 'ovranto-' + app + ':pilot';
    assert.ok(workflow.includes('docker build -f apps/' + app + '/Dockerfile -t ' + tag));
    assert.ok(workflow.includes('node apps/' + app + '/scripts/docker-smoke.mjs ' + tag));
    assert.ok(read('apps/' + app + '/scripts/docker-smoke.mjs').includes(tag));
    assert.ok(read('infra/docker/compose.full-stack.yaml').includes('image: ' + tag));
  });
}

test('website locale publication changes invalidate build output', () => {
  assert.ok(JSON.parse(read('turbo.json')).tasks.build.env.includes('LANDING_ENABLE_I18N_ROUTES'));
});

test('API mutable image tags are aligned with CI and source Compose without changing project identity', () => {
  const workflow = read('.github/workflows/ci.yml');
  const compose = read('infra/docker/compose.prod.yaml');
  assert.match(compose, /^name: gym-platform-api$/m);
  assert.match(compose, /^  avatars:$/m);
  for (const target of ['runtime', 'migrate']) {
    assert.match(compose, new RegExp('image: ovranto-api:' + target + '-local'));
    const bake = read('infra/docker/ci-api-bake.hcl');
    const targetBlock = bake.split('target "' + target + '" {')[1];
    assert.ok(targetBlock);
    assert.ok(targetBlock.includes('tags     = ["ovranto-api:' + target + '-ci"]'));
    assert.ok(workflow.includes('ovranto-api:' + target + '-ci -ec'));
  }
  assert.match(read('infra/docker/compose.digest.prod.yaml'), /DEPLOY_RUNTIME_IMAGE:\?/);
  assert.match(
    read('infra/docker/compose.full-stack.yaml'),
    /^name: gym-platform-full-stack-pilot$/m,
  );
  assert.match(read('infra/docker/compose.yaml'), /^name: gym-platform-local$/m);
});

test('staging project identities remain distinct from local and production resources', () => {
  const projects = {
    candidate: 'ovranto-staging',
    integration: 'ovranto-staging-integration',
    mail: 'ovranto-staging-mail',
    stateful: 'ovranto-staging-state',
    home: 'ovranto-staging-home',
  };
  for (const [overlay, project] of Object.entries(projects)) {
    const compose = read('infra/docker/compose.staging.' + overlay + '.yaml');
    assert.deepEqual(
      [...compose.matchAll(/^name: (.+)$/gm)].map((match) => match[1]),
      [project],
    );
  }

  // Existing local project labels determine actual persisted volume discovery.
  const local = read('infra/docker/compose.yaml');
  assert.match(local, /^name: gym-platform-local$/m);
  const volumes = local.split(/^volumes:\s*$/m)[1];
  assert.ok(volumes);
  for (const volume of ['postgres_data', 'redis_data', 'mailpit_data']) {
    assert.match(volumes, new RegExp('^  ' + volume + ':$', 'm'));
  }
});
