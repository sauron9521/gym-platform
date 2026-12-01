import assert from 'node:assert/strict';
import { test } from 'vitest';
import { assertArtifactCertificate } from './artifact-attestation.mjs';
import { canonicalRepository, legacyRepository, repositoryId } from './repository-identity.mjs';

const workflow = '.github/workflows/release-full-stack.yml';
const commit = 'a'.repeat(40);
const runId = '46188235289';

for (const repository of [legacyRepository, canonicalRepository]) {
  const base = 'https://github.com/' + repository;
  const signer = base + '/' + workflow + '@refs/heads/main';
  const certificate = {
    sourceRepositoryIdentifier: String(repositoryId),
    issuer: 'https://token.actions.githubusercontent.com',
    sourceRepositoryURI: base,
    sourceRepositoryDigest: commit,
    sourceRepositoryRef: 'refs/heads/main',
    buildSignerURI: signer,
    runInvocationURI: base + '/actions/runs/' + runId + '/attempts/1',
  };
  const verify = (san, changes = {}) =>
    assertArtifactCertificate(
      [
        {
          verificationResult: {
            signature: { certificate: { ...certificate, subjectAlternativeName: san, ...changes } },
          },
        },
      ],
      repository,
      workflow,
      commit,
      runId,
      [workflow],
      1,
    );
  test(`${repository}: accepts exact verified URI in both gh SAN formats`, () => {
    assert.doesNotThrow(() => verify(signer));
    assert.doesNotThrow(() => verify({ type: 'URI', value: signer }));
  });
  test(`${repository}: rejects wrong or malformed SANs without relaxing certificate checks`, () => {
    for (const san of [
      undefined,
      null,
      '',
      signer + '/extra',
      signer.replace('main', 'feature'),
      [signer],
      { value: signer },
      { type: 'DNS', value: signer },
      { type: 'URI', value: signer + '/extra' },
    ]) {
      assert.throws(() => verify(san));
    }
    for (const changes of [
      { sourceRepositoryIdentifier: '1' },
      { sourceRepositoryURI: base + '-other' },
      { sourceRepositoryDigest: 'b'.repeat(40) },
      { buildSignerURI: signer + '/extra' },
      { runInvocationURI: certificate.runInvocationURI.replace('/attempts/1', '/attempts/2') },
    ])
      assert.throws(() => verify(signer, changes));
  });
}
