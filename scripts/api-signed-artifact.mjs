// Candidate read-only verifier. No CLI, default adapter, pull or activation route.
// API v1 publication receipt is NOT independently attested; its exact publisher
// run and all immutable OCI subjects must be independently verified.
import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertArtifactRepository, assertRepository } from './repository-identity.mjs';
import { validateApiReleaseIdentity } from './api-digest-identity.mjs';
import { verifyRepositoryMainCi } from './release-ci-gate.mjs';
import { validateManifest } from './release-bundle.mjs';
import { verifyAttestation } from './artifact-attestation.mjs';
import { verifyPulledImage } from './staging-smoke.mjs';

const builder = '.github/workflows/release-artifacts.yml';
const publisher = '.github/workflows/publish-ghcr.yml';
const workflows = Object.freeze([builder, publisher]);
const predicates = ['https://slsa.dev/provenance/v1', 'https://spdx.dev/Document/v2.3'];
const components = ['runtime', 'migrate'];
const maxBytes = 128_000;

export function validateApiArtifactRequest(request) {
  const {
    currentRepository,
    artifactRepository,
    sourceSha,
    publishSha,
    releaseRunId,
    publishRun,
    runtime,
    migrate,
  } = request;
  assertArtifactRepository(currentRepository, artifactRepository);
  validateApiReleaseIdentity({ runtime, migrate, sourceSha, publishSha }, artifactRepository);
  for (const id of [releaseRunId, publishRun]) {
    assert.equal(typeof id, 'string');
    assert.match(id, /^[1-9][0-9]{0,15}$/);
    assert.ok(Number.isSafeInteger(Number(id)));
  }
  assert.notEqual(releaseRunId, publishRun);
  return {
    currentRepository,
    artifactRepository,
    sourceSha,
    publishSha,
    releaseRunId,
    publishRun,
    runtime,
    migrate,
  };
}

function validateRun(run, currentRepository, artifactRepository, workflow, commit, runId) {
  assertRepository(run?.repository, currentRepository);
  assert.equal(run.id, Number(runId));
  assert.equal(run.head_sha, commit);
  assert.equal(run.head_branch, 'main');
  assert.equal(run.event, 'workflow_dispatch');
  assert.equal(run.status, 'completed');
  assert.equal(run.conclusion, 'success');
  assert.ok(
    [
      workflow,
      artifactRepository + '/' + workflow + '@refs/heads/main',
      artifactRepository + '/' + workflow + '@main',
    ].includes(run.path),
  );
  assert.ok(Number.isFinite(Date.parse(run.created_at ?? '')));
  assert.ok(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
}

function readReceipt(dir) {
  assert.deepEqual(readdirSync(dir), ['ghcr-digests.json']);
  const path = join(dir, 'ghcr-digests.json');
  const info = lstatSync(path);
  assert.ok(info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= maxBytes);
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function verifyApiArtifact(request, manifestBytes, execute) {
  const r = validateApiArtifactRequest(request);
  assert.equal(typeof execute, 'function');
  assert.ok(
    Buffer.isBuffer(manifestBytes) && manifestBytes.length > 0 && manifestBytes.length <= maxBytes,
  );
  const gh = (...args) => execute('gh', args);
  const dir = mkdtempSync(join(tmpdir(), 'signed-api-candidate-'));
  try {
    const repo = 'repos/' + r.currentRepository;
    assertRepository(JSON.parse(gh('api', repo)), r.currentRepository);
    const build = JSON.parse(gh('api', repo + '/actions/runs/' + r.releaseRunId));
    const publish = JSON.parse(gh('api', repo + '/actions/runs/' + r.publishRun));
    validateRun(
      build,
      r.currentRepository,
      r.artifactRepository,
      builder,
      r.sourceSha,
      r.releaseRunId,
    );
    validateRun(
      publish,
      r.currentRepository,
      r.artifactRepository,
      publisher,
      r.publishSha,
      r.publishRun,
    );
    assert.ok(Date.parse(build.created_at) <= Date.parse(publish.created_at));
    const ci = verifyRepositoryMainCi(
      JSON.parse(
        gh(
          'api',
          repo +
            '/actions/workflows/ci.yml/runs?head_sha=' +
            r.sourceSha +
            '&branch=main&event=push&per_page=100',
        ),
      ),
      r.currentRepository,
      r.sourceSha,
    );
    const receiptName = 'ghcr-digests-' + r.sourceSha + '-' + r.releaseRunId;
    const listing = JSON.parse(
      gh('api', repo + '/actions/runs/' + r.publishRun + '/artifacts?per_page=100'),
    );
    assert.ok(
      Number.isSafeInteger(listing.total_count) &&
        listing.total_count >= 1 &&
        listing.total_count <= 100,
    );
    assert.equal(listing.artifacts?.length, listing.total_count);
    const matching = listing.artifacts.filter((artifact) => artifact.name === receiptName);
    assert.equal(matching.length, 1);
    const artifact = matching[0];
    assert.equal(artifact.expired, false);
    assert.equal(artifact.workflow_run?.id, Number(r.publishRun));
    if (artifact.workflow_run.head_sha !== undefined)
      assert.equal(artifact.workflow_run.head_sha, r.publishSha);
    assert.ok(Number.isSafeInteger(artifact.id) && artifact.id > 0);
    assert.ok(
      Number.isSafeInteger(artifact.size_in_bytes) &&
        artifact.size_in_bytes > 0 &&
        artifact.size_in_bytes <= 1_000_000,
    );
    const receiptDir = mkdtempSync(join(dir, 'receipt-'));
    gh(
      'run',
      'download',
      r.publishRun,
      '--repo',
      r.currentRepository,
      '--name',
      receiptName,
      '--dir',
      receiptDir,
    );
    const refs = readReceipt(receiptDir);
    assert.deepEqual(refs, { runtime: r.runtime, migrate: r.migrate });
    const manifestPath = join(dir, 'manifest.json');
    writeFileSync(manifestPath, manifestBytes, { flag: 'wx', mode: 0o600 });
    const attest = (subject, workflow, sha, run, predicate) =>
      verifyAttestation(
        execute,
        dir,
        r.currentRepository,
        r.artifactRepository,
        subject,
        workflow,
        sha,
        run,
        predicate,
        {
          workflows,
          expectedAttempt: workflow === builder ? build.run_attempt : publish.run_attempt,
        },
      );
    // Even the old-era candidate requires the exact verified certificate.
    attest(manifestPath, builder, r.sourceSha, r.releaseRunId, predicates[0]);
    const manifest = validateManifest(JSON.parse(readFileSync(manifestPath, 'utf8')), {
      repository: r.artifactRepository,
      commit: r.sourceSha,
      'run-id': r.releaseRunId,
    });
    assert.deepEqual(Object.keys(manifest.images).sort(), ['migrate', 'runtime']);
    assert.notEqual(manifest.images.runtime.id, manifest.images.migrate.id);
    for (const component of components)
      for (const predicate of predicates)
        attest('oci://' + refs[component], publisher, r.publishSha, r.publishRun, predicate);
    // The explicit adapter may inspect images already cached by an operator.
    // Never pull, load, build, tag, execute or alter a Docker image.
    for (const component of components) {
      const ref = refs[component];
      const image = JSON.parse(
        execute('docker', ['image', 'inspect', ref, '--format', '{{json .}}']),
      );
      verifyPulledImage(image, ref, r.sourceSha);
      assert.equal(image.Id, manifest.images[component].id);
      assert.equal(
        image.Config?.Labels?.['org.opencontainers.image.source'],
        'https://github.com/' + r.artifactRepository,
      );
    }
    return {
      artifactRepository: r.artifactRepository,
      currentRepository: r.currentRepository,
      sourceSha: r.sourceSha,
      releaseRunId: r.releaseRunId,
      publishSha: r.publishSha,
      publishRun: r.publishRun,
      ciRunId: ci.runId,
      runtime: refs.runtime,
      migrate: refs.migrate,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
