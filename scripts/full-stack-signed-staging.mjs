// Manual runner: verify exact successful builder/publisher runs, signed files
// and OCI attestations before any container or migration is created.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveFingerprint } from './release-bundle.mjs';
import {
  assertArtifactRepository,
  assertRepository,
  assertLegacyReleaseRepository,
  repositoryId,
  legacyRepository,
} from './repository-identity.mjs';
import { verifyRepositoryMainCi } from './release-ci-gate.mjs';
import {
  components,
  identity,
  publisher,
  builder,
  validateRun,
  validateManifest,
  validateReceipt,
  verifyImage,
} from './full-stack-release.mjs';
import { runFullStackRehearsal } from './full-stack-rehearsal.mjs';

export function validatePublisherRun(run, repository, commit, id, currentRepository = repository) {
  assertArtifactRepository(currentRepository, repository);
  identity(repository, commit, id);
  assert.equal(String(run?.id), id);
  assertRepository(run.repository, currentRepository);
  assert.equal(run.head_sha, commit);
  assert.equal(run.head_branch, 'main');
  assert.equal(run.event, 'workflow_dispatch');
  assert.equal(run.status, 'completed');
  assert.equal(run.conclusion, 'success');
  assert.ok(
    [
      publisher,
      repository + '/' + publisher + '@refs/heads/main',
      repository + '/' + publisher + '@main',
    ].includes(run.path),
  );
}
export function validateRequest(env) {
  assertLegacyReleaseRepository(env.GITHUB_REPOSITORY);
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.CONFIRM_STAGING, 'RUN_SIGNED_FULL_STACK_REHEARSAL');
  const source = identity(env.GITHUB_REPOSITORY, env.SOURCE_SHA, env.RELEASE_RUN_ID);
  identity(source.repository, env.PUBLISH_SHA, env.PUBLISH_RUN_ID);
  assert.notEqual(source.runId, env.PUBLISH_RUN_ID);
  return { source, publishSha: env.PUBLISH_SHA, publishRun: env.PUBLISH_RUN_ID };
}
const call = (command, args, cwd) => {
  assert.ok(!process.env.GH_HOST || process.env.GH_HOST === 'github.com', 'Unexpected GitHub host');
  return execFileSync(command, args, {
    cwd,
    maxBuffer: 16 * 1024 * 1024,
    encoding: 'utf8',
    timeout: 180000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
};
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
// The hosted entry point remains legacy-only. No new workflow input or env
// switch can activate a renamed repository or candidate artifact-era path.
export async function verifySignedRelease(env, execute = call) {
  const { source, publishSha, publishRun } = validateRequest(env);
  return verifyArtifactRelease(
    {
      currentRepository: source.repository,
      artifactRepository: source.repository,
      sourceSha: source.commit,
      releaseRunId: source.runId,
      publishSha,
      publishRun,
    },
    execute,
  );
}

// Explicit verification-only request, not inferred from untrusted receipts.
export function validateArtifactRequest(request) {
  const { currentRepository, artifactRepository, sourceSha, releaseRunId, publishSha, publishRun } =
    request;
  assertArtifactRepository(currentRepository, artifactRepository);
  const source = identity(artifactRepository, sourceSha, releaseRunId);
  identity(artifactRepository, publishSha, publishRun);
  assert.notEqual(releaseRunId, publishRun);
  return { currentRepository, source, publishSha, publishRun };
}

// Only cryptographically verified certificate fields are identity evidence,
// not caller-controlled provenance predicate claims. Fail closed on missing
// fields, wrong source, unexpected signer or run (including recreated repos).
export function assertArtifactCertificate(results, repository, workflow, commit, runId) {
  identity(repository, commit, runId);
  assert.ok([builder, publisher].includes(workflow));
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
        cert.subjectAlternativeName?.type === 'URI' &&
        cert.subjectAlternativeName.value === signer &&
        typeof cert.runInvocationURI === 'string' &&
        cert.runInvocationURI.startsWith(runPrefix) &&
        /^[1-9][0-9]*$/.test(cert.runInvocationURI.slice(runPrefix.length))
      );
    }),
    'Verified certificate does not bind the exact artifact era, repository ID and workflow run',
  );
}

function verifyAttestation(
  execute,
  dir,
  currentRepository,
  source,
  subject,
  workflow,
  commit,
  runId,
  predicate,
) {
  const gh = (...args) => execute('gh', args);
  const original = source.repository;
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
  if (currentRepository === legacyRepository) {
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
  assertArtifactCertificate(verified, original, workflow, commit, runId);
}

// Explicit adapter is mandatory for the candidate cross-era verifier. This
// module exposes no canonical hosted execution path until separately accepted.
export async function verifyArtifactRelease(request, execute) {
  const { currentRepository, source, publishSha, publishRun } = validateArtifactRequest(request);
  assert.equal(typeof execute, 'function');
  const gh = (...args) => execute('gh', args);
  const docker = (...args) => execute('docker', args);
  const repository = currentRepository;
  const dir = mkdtempSync(join(tmpdir(), 'signed-full-stack-'));
  try {
    assertRepository(JSON.parse(gh('api', 'repos/' + repository)), repository);
    validateRun(
      JSON.parse(gh('api', 'repos/' + repository + '/actions/runs/' + source.runId)),
      source,
      repository,
    );
    validatePublisherRun(
      JSON.parse(gh('api', 'repos/' + repository + '/actions/runs/' + publishRun)),
      source.repository,
      publishSha,
      publishRun,
      repository,
    );
    verifyRepositoryMainCi(
      JSON.parse(
        gh(
          'api',
          'repos/' +
            repository +
            '/actions/workflows/ci.yml/runs?head_sha=' +
            source.commit +
            '&branch=main&event=push&per_page=100',
        ),
      ),
      repository,
      source.commit,
    );
    gh(
      'run',
      'download',
      publishRun,
      '--repo',
      repository,
      '--name',
      'full-stack-digests-' + source.commit + '-' + source.runId,
      '--dir',
      dir,
    );
    const manifestPath = join(dir, 'manifest.json'),
      receiptPath = join(dir, 'receipt.json');
    const attest = (subject, workflow, commit, runId, predicate) =>
      verifyAttestation(
        execute,
        dir,
        repository,
        source,
        subject,
        workflow,
        commit,
        runId,
        predicate,
      );
    attest(manifestPath, builder, source.commit, source.runId, 'https://slsa.dev/provenance/v1');
    attest(receiptPath, publisher, publishSha, publishRun, 'https://slsa.dev/provenance/v1');
    const manifest = validateManifest(json(manifestPath), source);
    const receipt = validateReceipt(
      json(receiptPath),
      manifest,
      (await archiveFingerprint(manifestPath)).sha256,
      publishSha,
      publishRun,
    );
    // All signatures must pass before the first pull, all image identities before migration.
    for (const c of components) {
      for (const predicate of ['https://slsa.dev/provenance/v1', 'https://spdx.dev/Document/v2.3'])
        attest('oci://' + receipt.images[c].ref, publisher, publishSha, publishRun, predicate);
    }
    for (const c of components) {
      const ref = receipt.images[c].ref;
      docker('pull', '--platform', 'linux/amd64', ref);
      const image = JSON.parse(docker('image', 'inspect', ref, '--format', '{{json .}}'));
      assert.ok(image.RepoDigests.includes(ref));
      verifyImage(image, manifest.images[c], source, c);
    }
    // Return only validated in-memory data; no token or mutable file path escapes.
    return { source, manifest, receipt };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
async function main() {
  const { receipt } = await verifySignedRelease(process.env);
  console.log('Signed full-stack receipt and all six OCI identities verified');
  await runFullStackRehearsal({ signedImages: receipt.images });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch {
    console.error('Signed full-stack staging rehearsal failed');
    process.exitCode = 1;
  }
}
