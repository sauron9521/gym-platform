// Pure shape/namespace validation, not signature verification or activation authority.
import assert from 'node:assert/strict';
import { components } from './full-stack-release.mjs';
import {
  artifactIdentity,
  assertArtifactRepository,
  canonicalRepository,
  legacyRepository,
} from './repository-identity.mjs';

export const fullStackServices = Object.freeze({
  api: 'runtime',
  migrate: 'migrate',
  landing: 'landing',
  web: 'web',
  trainer: 'trainer',
  admin: 'admin',
});

export function validateFullStackDigests(images, repository) {
  const prefix = artifactIdentity(repository).fullStackPrefix;
  assert.ok(images && typeof images === 'object' && !Array.isArray(images));
  assert.deepEqual(Object.keys(images).sort(), [...components].sort());
  const digests = components.map((component) => {
    const ref = images[component];
    assert.equal(typeof ref, 'string');
    const [name, digest, ...extra] = ref.split('@');
    assert.equal(name, prefix + component);
    assert.match(digest ?? '', /^sha256:[a-f0-9]{64}$/);
    assert.equal(extra.length, 0);
    return digest;
  });
  assert.equal(new Set(digests).size, components.length, 'Duplicate component digest');
  return { repository, digests };
}

// Infer only the syntactic namespace of a complete digest set. The caller
// still needs independently verified artifact-era/receipt metadata.
export function identifyFullStackDigests(images) {
  const repository = [legacyRepository, canonicalRepository].find(
    (name) =>
      typeof images?.runtime === 'string' &&
      images.runtime.startsWith(artifactIdentity(name).fullStackPrefix + 'runtime@'),
  );
  assert.ok(repository, 'Unknown full-stack artifact namespace');
  return validateFullStackDigests(images, repository);
}

export function validateForwardDigestPair(previous, target, currentRepository) {
  const a = identifyFullStackDigests(previous);
  const b = identifyFullStackDigests(target);
  if (currentRepository !== undefined) {
    assertArtifactRepository(currentRepository, a.repository);
    assertArtifactRepository(currentRepository, b.repository);
  }
  assert.ok(
    a.repository !== canonicalRepository || b.repository === canonicalRepository,
    'Reverse artifact-era upgrade is not permitted',
  );
  assert.equal(
    new Set([...a.digests, ...b.digests]).size,
    components.length * 2,
    'Digest reused across release pair',
  );
  return { previous: a.repository, target: b.repository };
}
