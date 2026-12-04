// Shared exact signer and certificate checks; no deployment entrypoint.
import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertArtifactRepository,
  assertRepositoryName,
  repositoryId,
  legacyRepository,
} from './repository-identity.mjs';

// Only cryptographically verified certificate fields are identity evidence,
// not caller-controlled provenance predicate claims. Fail closed on missing
// fields, wrong source, unexpected signer or run (including recreated repos).
export function assertArtifactCertificate(
  results,
  repository,
  workflow,
  commit,
  runId,
  workflows,
  expectedAttempt,
) {
  assertRepositoryName(repository);
  assert.match(commit, /^[a-f0-9]{40}$/);
  assert.match(runId, /^[1-9][0-9]{0,15}$/);
  assert.ok(workflows.includes(workflow));
  if (expectedAttempt !== undefined)
    assert.ok(Number.isSafeInteger(expectedAttempt) && expectedAttempt > 0);
  const base = 'https://github.com/' + repository;
  const signer = base + '/' + workflow + '@refs/heads/main';
  const runPrefix = base + '/actions/runs/' + runId + '/attempts/';
  assert.ok(Array.isArray(results) && results.length > 0, 'No verified attestation result');
  assert.ok(
    results.some((entry) => {
      const cert = entry?.verificationResult?.signature?.certificate;
      return (
        cert?.sourceRepositoryIdentifier === String(repositoryId) &&
        cert.issuer === 'https://token.actions.githubusercontent.com' &&
        cert.sourceRepositoryURI === base &&
        cert.sourceRepositoryDigest === commit &&
        cert.sourceRepositoryRef === 'refs/heads/main' &&
        cert.buildSignerURI === signer &&
        // gh versions expose the verified URI SAN as either a string or a typed object.
        (cert.subjectAlternativeName === signer ||
          (cert.subjectAlternativeName?.type === 'URI' &&
            cert.subjectAlternativeName.value === signer)) &&
        typeof cert.runInvocationURI === 'string' &&
        cert.runInvocationURI.startsWith(runPrefix) &&
        /^[1-9][0-9]*$/.test(cert.runInvocationURI.slice(runPrefix.length)) &&
        (expectedAttempt === undefined || cert.runInvocationURI === runPrefix + expectedAttempt)
      );
    }),
    'Verified certificate does not bind the exact artifact era, repository ID and workflow run',
  );
}

export function verifyAttestation(
  execute,
  dir,
  currentRepository,
  original,
  subject,
  workflow,
  commit,
  runId,
  predicate,
  { workflows, preserveLegacyOnline = false, expectedAttempt },
) {
  const gh = (...args) => execute('gh', args);
  assertArtifactRepository(currentRepository, original);
  assert.ok(workflows.includes(workflow));
  assert.ok(
    ['https://slsa.dev/provenance/v1', 'https://spdx.dev/Document/v2.3'].includes(predicate),
  );
  const args = [
    'attestation',
    'verify',
    subject,
    '--repo',
    original,
    '--signer-workflow',
    original + '/' + workflow,
    '--source-ref',
    'refs/heads/main',
    '--source-digest',
    commit,
    '--predicate-type',
    predicate,
  ];

  // Preserve the existing online legacy verification path exactly.
  if (preserveLegacyOnline && currentRepository === legacyRepository) {
    gh(...args);
    return;
  }

  // Same-era canonical verification can use GitHub's online lookup. The
  // historical path fetches bundles via the current trusted repository but
  // verifies against the original exact signer/repository and stable ID.
  if (currentRepository !== original) {
    const bundleDir = mkdtempSync(join(dir, 'attestation-'));
    execute(
      'gh',
      [
        'attestation',
        'download',
        subject,
        '--repo',
        currentRepository,
        '--predicate-type',
        predicate,
      ],
      bundleDir,
    );
    const files = readdirSync(bundleDir);
    assert.equal(files.length, 1, 'Expected exactly one attestation bundle file');
    assert.match(files[0], /^sha256[:-][a-f0-9]{64}\.jsonl$/);
    const bundle = join(bundleDir, files[0]);
    const info = lstatSync(bundle);
    assert.ok(
      info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= 16 * 1024 * 1024,
    );
    args.push('--bundle', bundle);
  }
  const verified = JSON.parse(gh(...args, '--format', 'json'));
  assertArtifactCertificate(
    verified,
    original,
    workflow,
    commit,
    runId,
    workflows,
    expectedAttempt,
  );
}
