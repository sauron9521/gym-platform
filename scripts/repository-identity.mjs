// NR001: trusted GitHub metadata identity and immutable artifact-era spelling.
// No repository lookup, network operation, permission or deployment authorization.
import assert from 'node:assert/strict';

export const repositoryId = 1455816474;
export const legacyRepository = 'sauron9521/gym-platform';
export const canonicalRepository = 'sauron9521/ovranto';

export function isRepositoryName(name) {
  return name === legacyRepository || name === canonicalRepository;
}

export function assertRepositoryName(name) {
  assert.ok(isRepositoryName(name), 'Untrusted OVRANTO repository name');
  return name;
}

// Use only metadata obtained from the trusted GitHub API, not a signed
// receipt's self-asserted repository field or untrusted workflow input.
export function matchesRepository(metadata, expectedName) {
  return (
    isRepositoryName(expectedName) &&
    metadata?.id === repositoryId &&
    metadata.full_name === expectedName
  );
}

export function assertRepository(metadata, expectedName) {
  assert.ok(matchesRepository(metadata, expectedName), 'Untrusted GitHub repository identity');
  return expectedName;
}

// GitHub Actions exposes a string repository ID in the hosted environment.
export function assertRepositoryContext(env) {
  assert.equal(env?.GITHUB_REPOSITORY_ID, String(repositoryId), 'Wrong GitHub repository ID');
  return assertRepositoryName(env.GITHUB_REPOSITORY);
}

// Artifact-era names are exact, immutable labels; do not infer them from
// current repository metadata or replace a historical name with an alias.
export function artifactIdentity(repository) {
  const name = assertRepositoryName(repository);
  const namespace = 'ghcr.io/' + name;
  return Object.freeze({
    repository: name,
    runtime: namespace,
    migrate: namespace + '-migrate',
    fullStackPrefix: namespace + '-full-stack-',
  });
}

// Until NM10 cross-era signed evidence and owner approval, the existing
// release execution gate remains pinned to the pre-rename repository.
export function assertLegacyReleaseRepository(repository) {
  assert.equal(repository, legacyRepository, 'Repository cutover NO-GO');
  return repository;
}

// Forward-only naming transition. A canonical-era artifact cannot have been
// published while the current repository still bears the legacy name.
export function assertArtifactRepository(currentRepository, artifactRepository) {
  assertRepositoryName(currentRepository);
  assertRepositoryName(artifactRepository);
  assert.ok(
    currentRepository === canonicalRepository || artifactRepository === legacyRepository,
    'Artifact era does not match the current repository',
  );
  return artifactRepository;
}
