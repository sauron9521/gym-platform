// Manual runner: verify exact successful builder/publisher runs, signed files
// and OCI attestations before any container or migration is created.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveFingerprint } from './release-bundle.mjs';
import {
  assertArtifactRepository,
  assertRepository,
  assertLegacyReleaseRepository,
} from './repository-identity.mjs';
import { verifyAttestation } from './artifact-attestation.mjs';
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
        source.repository,
        subject,
        workflow,
        commit,
        runId,
        predicate,
        { workflows: [builder, publisher], preserveLegacyOnline: true },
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
