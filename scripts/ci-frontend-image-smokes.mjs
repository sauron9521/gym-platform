import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const frontends = [
  ['landing', 'website'],
  ['web', 'athlete'],
  ['trainer', 'trainer'],
  ['admin', 'admin'],
];

// Called after the random project has passed isolation validation and its
// frontend images have been built. No registry or cross-runner transfer.
// Smoke scripts receive immutable image IDs, not mutable pilot tags.
export function smokeCiFrontendImages({ root, config, expectedImages, inspect, smoke }) {
  const images = frontends.map(([service, app]) => {
    const model = config.services[service];
    const tag = expectedImages[service];
    assert.equal(model.image, tag);
    assert.deepEqual(model.build, {
      context: resolve(root),
      dockerfile: 'apps/' + app + '/Dockerfile',
    });
    const id = inspect(tag);
    assert.match(id, /^sha256:[a-f0-9]{64}$/, 'Invalid frontend image identity');
    return { service, app, tag, id };
  });
  assert.equal(
    new Set(images.map(({ id }) => id)).size,
    images.length,
    'Frontend images must differ',
  );
  for (const { app, id } of images) {
    smoke('apps/' + app + '/scripts/docker-smoke.mjs', id);
  }
  for (const { tag, id } of images) {
    assert.equal(inspect(tag), id, 'Rehearsal frontend image identity changed');
  }
  console.log('All four standalone frontend smoke suites passed on exact rehearsal image IDs.');
}
