import assert from 'node:assert/strict';
import { test } from 'vitest';
import { components } from './full-stack-release.mjs';
import { canonicalRepository, legacyRepository } from './repository-identity.mjs';
import {
  fullStackServices,
  identifyFullStackDigests,
  validateFullStackDigests,
  validateForwardDigestPair,
} from './full-stack-digest-identity.mjs';
import { withStagingIntegration, validateImageOnlyChange } from './staging-integration-fixture.mjs';
import { runFullStackRehearsal } from './full-stack-rehearsal.mjs';
const refs = (repository, offset = 1) =>
  Object.fromEntries(
    components.map((c, i) => [
      c,
      'ghcr.io/' +
        repository +
        '-full-stack-' +
        c +
        '@sha256:' +
        (i + offset).toString(16).repeat(64),
    ]),
  );
const model = (images) => ({
  name: 'fixture',
  services: Object.fromEntries(
    Object.entries(fullStackServices).map(([s, c]) => [s, { image: images[c], restart: 'no' }]),
  ),
  volumes: { avatars: { name: 'fixture_avatars' } },
});
test.each([legacyRepository, canonicalRepository])('exact six digest set for %s', (repository) => {
  const images = refs(repository);
  assert.equal(identifyFullStackDigests(images).repository, repository);
  assert.equal(validateFullStackDigests(images, repository).digests.length, 6);
  for (const mutate of [
    (x) => {
      delete x.admin;
    },
    (x) => {
      x.extra = x.web;
    },
    (x) => {
      x.admin = x.web;
    },
    (x) => {
      x.admin = x.admin.replace(
        repository,
        repository === legacyRepository ? canonicalRepository : legacyRepository,
      );
    },
    (x) => {
      x.admin = x.admin.replace('sauron9521', 'other');
    },
    (x) => {
      x.admin += '@sha256:' + 'f'.repeat(64);
    },
    (x) => {
      x.admin = x.admin.split('@')[0] + ':latest';
    },
    (x) => {
      x.admin = x.admin.toUpperCase();
    },
    (x) => {
      x.admin = x.admin.replace('ghcr.io', 'docker.io');
    },
    (x) => {
      x.admin = null;
    },
    (x) => {
      x.admin = x.admin.split('@')[0] + '@' + x.web.split('@')[1];
    },
  ]) {
    const bad = structuredClone(images);
    mutate(bad);
    assert.throws(() => validateFullStackDigests(bad, repository));
    assert.throws(() => identifyFullStackDigests(bad));
  }
  assert.throws(() => validateFullStackDigests(images, 'other/repo'));
  assert.throws(() =>
    validateFullStackDigests(
      images,
      repository === legacyRepository ? canonicalRepository : legacyRepository,
    ),
  );
});
test.each([
  [legacyRepository, legacyRepository],
  [legacyRepository, canonicalRepository],
  [canonicalRepository, canonicalRepository],
])('forward digest pair and image-only model change %s to %s', (previous, target) => {
  const a = refs(previous),
    b = refs(target, 7);
  assert.deepEqual(validateForwardDigestPair(a, b, canonicalRepository), { previous, target });
  validateImageOnlyChange(model(a), model(b), b);
  const changed = model(b);
  changed.volumes.avatars.name = 'wrong';
  assert.throws(() => validateImageOnlyChange(model(a), changed, b));
  const reused = structuredClone(b);
  reused.admin = reused.admin.split('@')[0] + '@' + a.runtime.split('@')[1];
  assert.throws(() => validateForwardDigestPair(a, reused, canonicalRepository));
  assert.throws(() => validateImageOnlyChange(model(a), model(reused), reused));
});
test('reverse or premature canonical upgrade is rejected', () => {
  const a = refs(legacyRepository),
    b = refs(canonicalRepository, 7);
  assert.throws(() => validateForwardDigestPair(b, a, canonicalRepository));
  assert.throws(() => validateForwardDigestPair(a, b, legacyRepository));
  assert.throws(() => validateForwardDigestPair(a, b, 'other/repo'));
});
test('existing executable rehearsal boundaries reject canonical and mixed families before callback or Docker', async () => {
  let called = false;
  const bad = refs(legacyRepository);
  bad.web = refs(canonicalRepository).web;
  for (const images of [
    refs(canonicalRepository),
    bad,
    { ...refs(legacyRepository), extra: 'latest' },
  ]) {
    await assert.rejects(
      withStagingIntegration(images, () => {
        called = true;
      }),
    );
    await assert.rejects(
      runFullStackRehearsal({
        signedImages: Object.fromEntries(Object.entries(images).map(([c, ref]) => [c, { ref }])),
      }),
    );
  }
  assert.equal(called, false);
});

test('explicit canonical pair reaches the real Compose renderer without starting containers', async () => {
  const previous = refs(canonicalRepository);
  const target = refs(canonicalRepository, 7);
  let rendered = false;
  await withStagingIntegration(
    previous,
    (context) => {
      assert.equal(context.model.services.api.image, previous.runtime);
      const alternate = context.renderAlternate(target);
      assert.equal(alternate.model.services.api.image, target.runtime);
      assert.equal(alternate.model.name, context.model.name);
      assert.throws(() => context.renderAlternate(refs(legacyRepository, 7)));
      assert.throws(() => context.renderAlternate(previous));
      rendered = true;
    },
    canonicalRepository,
    canonicalRepository,
  );
  assert.equal(rendered, true);
});

test('explicit era mismatch and reverse transition are rejected before Compose', async () => {
  for (const [images, target, previous] of [
    [refs(canonicalRepository), canonicalRepository, legacyRepository],
    [refs(legacyRepository), canonicalRepository, canonicalRepository],
    [refs(canonicalRepository), legacyRepository, canonicalRepository],
    [refs(canonicalRepository), canonicalRepository, 'other/repo'],
  ]) {
    await assert.rejects(
      withStagingIntegration(images, () => assert.fail('Unexpected callback'), target, previous),
    );
  }
});
