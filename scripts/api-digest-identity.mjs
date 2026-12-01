// Pure API image identity contract. No attestation, host access or authorization.
import assert from 'node:assert/strict';
import {
  artifactIdentity,
  assertArtifactRepository,
  legacyRepository,
  canonicalRepository,
} from './repository-identity.mjs';

const sha = /^[a-f0-9]{40}$/;
const digest = /^sha256:[a-f0-9]{64}$/;

export function validateApiDigest(ref, component, repository = legacyRepository) {
  assert.ok(['runtime', 'migrate'].includes(component));
  assert.equal(typeof ref, 'string');
  const [name, value, ...extra] = ref.split('@');
  assert.equal(name, artifactIdentity(repository)[component]);
  assert.match(value ?? '', digest);
  assert.equal(extra.length, 0);
  return value;
}

export function identifyApiDigest(ref, component) {
  for (const repository of [legacyRepository, canonicalRepository]) {
    if (typeof ref === 'string' && ref.startsWith(artifactIdentity(repository)[component] + '@')) {
      return { repository, digest: validateApiDigest(ref, component, repository) };
    }
  }
  throw new Error('Untrusted API image namespace');
}

export function validateApiDigestPair(pair, repository = legacyRepository) {
  const runtime = validateApiDigest(pair?.runtime, 'runtime', repository);
  const migrate = validateApiDigest(pair?.migrate, 'migrate', repository);
  assert.notEqual(runtime, migrate, 'Runtime and migration digests must be distinct');
  return { repository, digests: [runtime, migrate] };
}

export function validateApiReleaseIdentity(pair, repository = legacyRepository) {
  const identity = validateApiDigestPair(pair, repository);
  assert.match(pair.sourceSha ?? '', sha);
  assert.match(pair.publishSha ?? '', sha);
  return identity;
}

export function validateApiForwardDigests(previous, target, currentRepository = legacyRepository) {
  const a = identifyApiDigest(previous?.runtime, 'runtime').repository;
  const b = identifyApiDigest(target?.runtime, 'runtime').repository;
  assertArtifactRepository(currentRepository, a);
  assertArtifactRepository(currentRepository, b);
  assert.ok(a !== canonicalRepository || b === canonicalRepository, 'Reverse era upgrade');
  const first = validateApiDigestPair(previous, a);
  const second = validateApiDigestPair(target, b);
  assert.match(previous.sourceSha ?? '', sha);
  assert.match(target.sourceSha ?? '', sha);
  assert.notEqual(previous.sourceSha, target.sourceSha);
  assert.equal(
    new Set([...first.digests, ...second.digests]).size,
    4,
    'Digest reused across API releases',
  );
  return { previous: a, target: b };
}

export function validateApiForwardPair(previous, target, currentRepository = legacyRepository) {
  const result = validateApiForwardDigests(previous, target, currentRepository);
  assert.match(previous.publishSha ?? '', sha);
  assert.match(target.publishSha ?? '', sha);
  return result;
}

// Only an offline identity candidate, not authority to activate canonical refs.
export function validateApiHostCandidate(input, currentRepository = legacyRepository) {
  const target = {
    runtime: input?.DEPLOY_RUNTIME_IMAGE,
    migrate: input?.DEPLOY_MIGRATE_IMAGE,
    sourceSha: input?.SOURCE_SHA,
    publishSha: input?.PUBLISH_SHA,
  };
  const repository = identifyApiDigest(target.runtime, 'runtime').repository;
  assertArtifactRepository(currentRepository, repository);
  const { digests } = validateApiReleaseIdentity(target, repository);
  const previous = input?.EXPECTED_CURRENT_IMAGE;
  if (previous !== 'none') {
    const old = identifyApiDigest(previous, 'runtime');
    assertArtifactRepository(currentRepository, old.repository);
    assert.ok(old.repository !== canonicalRepository || repository === canonicalRepository);
    assert.ok(!digests.includes(old.digest), 'Expected current digest reused');
  }
  return {
    runtime: target.runtime,
    migrate: target.migrate,
    sourceSha: target.sourceSha,
    publisherSha: target.publishSha,
    previous,
  };
}
