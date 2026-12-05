import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'vitest';
import { parse } from 'yaml';
import { smokeCiFrontendImages } from './ci-frontend-image-smokes.mjs';

const root = resolve('checkout');
const apps = { landing: 'website', web: 'athlete', trainer: 'trainer', admin: 'admin' };
const ids = Object.fromEntries(
  Object.keys(apps).map((service, i) => [service, 'sha256:' + String(i + 1).repeat(64)]),
);
function fixture() {
  const expectedImages = Object.fromEntries(
    Object.keys(apps).map((service) => [service, 'random-project-' + service + ':local']),
  );
  const config = {
    services: Object.fromEntries(
      Object.entries(apps).map(([service, app]) => [
        service,
        {
          image: expectedImages[service],
          build: { context: root, dockerfile: 'apps/' + app + '/Dockerfile' },
        },
      ]),
    ),
  };
  const inspected = [];
  const smoked = [];
  const inspect = (tag) => {
    const service = Object.keys(apps).find((service) => expectedImages[service] === tag);
    inspected.push(service);
    return ids[service];
  };
  return {
    root,
    expectedImages,
    config,
    inspect,
    smoke: (...args) => smoked.push(args),
    smoked,
    inspected,
  };
}

test('reuse passes all four original smoke scripts immutable image IDs and rechecks tags', () => {
  const f = fixture();
  smokeCiFrontendImages(f);
  assert.deepEqual(
    f.smoked,
    Object.entries(apps).map(([service, app]) => [
      'apps/' + app + '/scripts/docker-smoke.mjs',
      ids[service],
    ]),
  );
  assert.deepEqual(f.inspected, [...Object.keys(apps), ...Object.keys(apps)]);
});

test('unexpected build definition, tag or image identity blocks smokes', () => {
  for (const change of [
    (f) => {
      f.config.services.web.build.context = '/unexpected';
    },
    (f) => {
      f.config.services.web.build.dockerfile = 'apps/admin/Dockerfile';
    },
    (f) => {
      f.config.services.web.build.args = { FLAG: 'other' };
    },
    (f) => {
      f.config.services.web.image = 'unexpected:tag';
    },
    (f) => {
      f.inspect = () => 'latest';
    },
    (f) => {
      f.inspect = () => ids.web;
    },
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => smokeCiFrontendImages(f));
    assert.deepEqual(f.smoked, []);
  }
});

test('smoke failure and post-smoke identity change fail closed', () => {
  const f = fixture();
  f.smoke = () => {
    throw new Error('smoke failed');
  };
  assert.throws(() => smokeCiFrontendImages(f), /smoke failed/);
  const g = fixture();
  const inspect = g.inspect;
  g.inspect = (tag) => (g.smoked.length === 4 ? ids.landing : inspect(tag));
  assert.throws(() => smokeCiFrontendImages(g), /identity changed/);
});

test('full hosted reuse routes standalone skips and retains all standalone commands for other runs', () => {
  const w = parse(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
  const route = w.jobs.changes.outputs.frontend_reuse;
  assert.equal(
    route,
    '$' +
      "{{ steps.select.outputs.full == 'true' && !(github.event.repository.private && vars.OVRANTO_CI_RUNNER == 'self-hosted') }}",
  );
  for (const [service, app] of Object.entries(apps)) {
    const job = w.jobs[service + '-docker'];
    assert.equal(
      job.if,
      'needs.changes.outputs.' +
        service +
        " == 'true' && needs.changes.outputs.frontend_reuse == 'false'",
    );
    assert.ok(
      job.steps.some(
        (step) =>
          step.run === 'docker build -f apps/' + app + '/Dockerfile -t ovranto-' + app + ':pilot .',
      ),
    );
    assert.ok(
      job.steps.some(
        (step) =>
          step.run === 'node apps/' + app + '/scripts/docker-smoke.mjs ovranto-' + app + ':pilot',
      ),
    );
    assert.ok(w.jobs.quality.needs.includes(service + '-docker'));
  }
  const step = w.jobs['api-docker'].steps.find(
    (step) => step.run === 'node scripts/full-stack-rehearsal.mjs --reuse-ci-api',
  );
  assert.equal(step.if, "needs.changes.outputs.full == 'true'");
  assert.deepEqual(step.env, {
    CI_REUSE_FRONTEND_SMOKES: '$' + '{{ needs.changes.outputs.frontend_reuse }}',
    CI_RUNNER_ENVIRONMENT: '$' + '{{ runner.environment }}',
  });
  const runner = readFileSync(new URL('./full-stack-rehearsal.mjs', import.meta.url), 'utf8');
  assert.ok(runner.indexOf("phase('build-images')") < runner.indexOf('smokeCiFrontendImages({'));
  assert.ok(
    runner.indexOf('smokeCiFrontendImages({') < runner.indexOf("phase('dependency-readiness')"),
  );
  assert.match(runner, /phase\('frontend-smokes'\)/);
  assert.match(runner, /CI_RUNNER_ENVIRONMENT === 'github-hosted'/);
});
