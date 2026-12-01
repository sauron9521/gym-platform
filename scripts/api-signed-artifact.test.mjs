import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'vitest';
import { verifyApiArtifact } from './api-signed-artifact.mjs';
import { buildManifest } from './release-bundle.mjs';
import {
  artifactIdentity,
  legacyRepository,
  canonicalRepository,
  repositoryId,
} from './repository-identity.mjs';

const builder = '.github/workflows/release-artifacts.yml';
const publisher = '.github/workflows/publish-ghcr.yml';
const provenance = 'https://slsa.dev/provenance/v1';
const spdx = 'https://spdx.dev/Document/v2.3';

function fixture(
  failure,
  currentRepository = canonicalRepository,
  artifactRepository = legacyRepository,
) {
  const ns = artifactIdentity(artifactRepository);
  const r = {
    currentRepository,
    artifactRepository,
    sourceSha: 'a'.repeat(40),
    publishSha: 'b'.repeat(40),
    releaseRunId: '123',
    publishRun: '456',
    runtime: ns.runtime + '@sha256:' + '1'.repeat(64),
    migrate: ns.migrate + '@sha256:' + '2'.repeat(64),
  };
  const manifest = buildManifest(
    {
      repository: artifactRepository,
      commit: r.sourceSha,
      runId: r.releaseRunId,
      runtimeId: 'sha256:' + '3'.repeat(64),
      migrateId: 'sha256:' + '4'.repeat(64),
      baseImage: 'node@sha256:' + '5'.repeat(64),
    },
    { sha256: 'e'.repeat(64), bytes: 123 },
  );
  if (failure === 'manifest-era')
    manifest.source.repository =
      artifactRepository === legacyRepository ? canonicalRepository : legacyRepository;
  if (failure === 'manifest-id') manifest.images.migrate.id = manifest.images.runtime.id;
  const bytes = Buffer.from(JSON.stringify(manifest));
  const metadata = { id: repositoryId, full_name: currentRepository };
  const run = (id, sha, path, created_at) => ({
    id: Number(id),
    repository: metadata,
    head_sha: sha,
    head_branch: 'main',
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    path,
    created_at,
    run_attempt: 1,
  });
  const b = run(r.releaseRunId, r.sourceSha, builder, '2026-11-01T12:00:00Z');
  const p = run(r.publishRun, r.publishSha, publisher, '2026-11-01T13:00:00Z');
  const ci = {
    ...run('100', r.sourceSha, '.github/workflows/ci.yml', '2026-11-01T11:00:00Z'),
    event: 'push',
  };
  const calls = [];
  let scratch;
  const execute = (command, args, cwd) => {
    calls.push([command, ...args]);
    if (command === 'gh' && args[0] === 'api') {
      const base = 'repos/' + currentRepository;
      if (args[1] === base)
        return JSON.stringify(failure === 'metadata' ? { ...metadata, id: 1 } : metadata);
      if (args[1] === base + '/actions/runs/' + r.releaseRunId)
        return JSON.stringify(
          failure === 'builder'
            ? { ...b, conclusion: 'failure' }
            : failure === 'builder-id'
              ? { ...b, repository: { ...metadata, id: 1 } }
              : b,
        );
      if (args[1] === base + '/actions/runs/' + r.publishRun)
        return JSON.stringify(
          failure === 'publisher'
            ? { ...p, path: builder }
            : failure === 'publisher-sha'
              ? { ...p, head_sha: r.sourceSha }
              : failure === 'chronology'
                ? { ...p, created_at: '2026-11-01T10:00:00Z' }
                : p,
        );
      if (args[1] === base + '/actions/runs/' + r.publishRun + '/artifacts?per_page=100') {
        const artifact = {
          name: 'ghcr-digests-' + r.sourceSha + '-' + r.releaseRunId,
          expired: false,
          id: 789,
          size_in_bytes: 1024,
          workflow_run: { id: Number(r.publishRun), head_sha: r.publishSha },
        };
        if (failure === 'artifact-expired') artifact.expired = true;
        if (failure === 'artifact-run') artifact.workflow_run.id = 1;
        if (failure === 'artifact-sha') artifact.workflow_run.head_sha = r.sourceSha;
        if (failure === 'artifact-size') artifact.size_in_bytes = 2_000_000;
        const artifacts = failure === 'artifact-duplicate' ? [artifact, artifact] : [artifact];
        return JSON.stringify({
          total_count: failure === 'artifact-partial' ? 2 : artifacts.length,
          artifacts,
        });
      }
      assert.equal(
        args[1],
        base +
          '/actions/workflows/ci.yml/runs?head_sha=' +
          r.sourceSha +
          '&branch=main&event=push&per_page=100',
      );
      return JSON.stringify({
        workflow_runs: failure === 'ci' ? [ci, { ...ci, id: 101, conclusion: 'failure' }] : [ci],
      });
    }
    if (command === 'gh' && args[0] === 'run') {
      assert.deepEqual(args.slice(0, -1), [
        'run',
        'download',
        r.publishRun,
        '--repo',
        currentRepository,
        '--name',
        'ghcr-digests-' + r.sourceSha + '-' + r.releaseRunId,
        '--dir',
      ]);
      const dir = args.at(-1);
      scratch = dirname(dir);
      if (failure === 'receipt-download') throw new Error('fixture unavailable');
      const refs = { runtime: r.runtime, migrate: r.migrate };
      if (failure === 'receipt-mismatch')
        refs.runtime = r.runtime.replace('1'.repeat(64), '9'.repeat(64));
      if (failure === 'receipt-extra-key') refs.sourceSha = r.sourceSha;
      if (failure === 'receipt-extra-file') writeFileSync(join(dir, 'unexpected'), 'fixture');
      if (failure === 'receipt-link') {
        writeFileSync(join(scratch, 'other.json'), JSON.stringify(refs));
        symlinkSync(join(scratch, 'other.json'), join(dir, 'ghcr-digests.json'));
      } else writeFileSync(join(dir, 'ghcr-digests.json'), JSON.stringify(refs));
      return '';
    }
    if (command === 'gh' && args[0] === 'attestation') {
      if (args[1] === 'download') {
        assert.notEqual(currentRepository, artifactRepository);
        assert.deepEqual(args.slice(3, 6), ['--repo', currentRepository, '--predicate-type']);
        if (failure === 'bundle') throw new Error('fixture missing bundle');
        writeFileSync(
          join(
            cwd,
            failure === 'bundle-name' ? 'wrong.jsonl' : 'sha256:' + '7'.repeat(64) + '.jsonl',
          ),
          'synthetic bundle',
        );
        return '';
      }
      assert.equal(args[1], 'verify');
      const subject = args[2],
        isManifest = !subject.startsWith('oci://');
      const workflow = isManifest ? builder : publisher;
      const sha = isManifest ? r.sourceSha : r.publishSha;
      const id = isManifest ? r.releaseRunId : r.publishRun;
      const predicate = args[12];
      assert.deepEqual(args.slice(3, 13), [
        '--repo',
        artifactRepository,
        '--signer-workflow',
        artifactRepository + '/' + workflow,
        '--source-ref',
        'refs/heads/main',
        '--source-digest',
        sha,
        '--predicate-type',
        predicate,
      ]);
      assert.deepEqual(args.slice(-2), ['--format', 'json']);
      if (isManifest) {
        assert.equal(predicate, provenance);
        assert.deepEqual(readFileSync(subject), bytes);
      } else assert.ok(['oci://' + r.runtime, 'oci://' + r.migrate].includes(subject));
      if (currentRepository !== artifactRepository) {
        assert.equal(args[13], '--bundle');
        assert.equal(readFileSync(args[14], 'utf8'), 'synthetic bundle');
      } else assert.equal(args.length, 15);
      if (
        (failure === 'manifest-signature' && isManifest) ||
        (failure === 'last-sbom' && subject === 'oci://' + r.migrate && predicate === spdx)
      )
        throw new Error('fixture signature failure');
      const base = 'https://github.com/' + artifactRepository;
      const signer = base + '/' + workflow + '@refs/heads/main';
      const cert = {
        sourceRepositoryIdentifier: String(repositoryId),
        issuer: 'https://token.actions.githubusercontent.com',
        sourceRepositoryURI: base,
        sourceRepositoryDigest: sha,
        sourceRepositoryRef: 'refs/heads/main',
        buildSignerURI: signer,
        subjectAlternativeName: { type: 'URI', value: signer },
        runInvocationURI: base + '/actions/runs/' + id + '/attempts/1',
      };
      const changes = {
        'cert-id': { sourceRepositoryIdentifier: '1' },
        'cert-missing': { sourceRepositoryIdentifier: undefined },
        'cert-uri': { sourceRepositoryURI: 'https://github.com/' + currentRepository },
        'cert-sha': { sourceRepositoryDigest: 'f'.repeat(40) },
        'cert-ref': { sourceRepositoryRef: 'refs/heads/feature' },
        'cert-signer': {
          buildSignerURI: signer.replace(workflow, '.github/workflows/publish-full-stack-ghcr.yml'),
        },
        'cert-san': {
          subjectAlternativeName: { type: 'URI', value: 'https://github.com/other/repo' },
        },
        'cert-run': { runInvocationURI: base + '/actions/runs/999/attempts/1' },
        'cert-attempt': { runInvocationURI: base + '/actions/runs/' + id + '/attempts/2' },
        'cert-issuer': { issuer: 'https://untrusted.invalid' },
      };
      if (failure === 'predicate-only')
        return JSON.stringify([{ verificationResult: { statement: { predicate: cert } } }]);
      return JSON.stringify([
        { verificationResult: { signature: { certificate: { ...cert, ...changes[failure] } } } },
      ]);
    }
    assert.equal(command, 'docker');
    const component = args[2] === r.runtime ? 'runtime' : 'migrate';
    assert.deepEqual(args, ['image', 'inspect', r[component], '--format', '{{json .}}']);
    const image = {
      Id: manifest.images[component].id,
      RepoDigests: [r[component]],
      Os: 'linux',
      Architecture: 'amd64',
      Config: {
        User: 'node',
        Labels: {
          'org.opencontainers.image.revision': r.sourceSha,
          'org.opencontainers.image.source': 'https://github.com/' + artifactRepository,
        },
      },
    };
    if (failure === 'image-id') image.Id = 'sha256:' + '9'.repeat(64);
    if (failure === 'image-digest') image.RepoDigests = [];
    if (failure === 'image-source')
      image.Config.Labels['org.opencontainers.image.source'] = 'https://github.com/other/repo';
    if (failure === 'image-root') image.Config.User = 'root';
    return JSON.stringify(image);
  };
  return {
    r,
    bytes,
    execute,
    calls,
    scratch: () => scratch,
    verify: () => verifyApiArtifact(r, bytes, execute),
  };
}

test.each([
  [legacyRepository, legacyRepository],
  [canonicalRepository, legacyRepository],
  [canonicalRepository, canonicalRepository],
])('API candidate verifies exact %s current and %s artifact identities', (current, era) => {
  const f = fixture(undefined, current, era);
  const result = f.verify();
  assert.deepEqual(result, { ...f.r, ciRunId: 100 });
  const verify = f.calls.filter((c) => c[1] === 'attestation' && c[2] === 'verify');
  const download = f.calls.filter((c) => c[1] === 'attestation' && c[2] === 'download');
  assert.equal(verify.length, 5);
  assert.equal(download.length, current === era ? 0 : 5);
  assert.equal(f.calls.filter((c) => c[0] === 'docker').length, 2);
  assert.ok(
    f.calls.findLastIndex((c) => c[1] === 'attestation') <
      f.calls.findIndex((c) => c[0] === 'docker'),
  );
  assert.ok(!existsSync(f.scratch()));
});

test.each([
  'metadata',
  'builder',
  'builder-id',
  'publisher',
  'publisher-sha',
  'chronology',
  'ci',
  'artifact-expired',
  'artifact-run',
  'artifact-sha',
  'artifact-size',
  'artifact-duplicate',
  'artifact-partial',
  'receipt-download',
  'receipt-mismatch',
  'receipt-extra-key',
  'receipt-extra-file',
  'receipt-link',
  'bundle',
  'bundle-name',
  'manifest-signature',
  'manifest-era',
  'manifest-id',
  'last-sbom',
  'cert-id',
  'cert-missing',
  'cert-uri',
  'cert-sha',
  'cert-ref',
  'cert-signer',
  'cert-san',
  'cert-run',
  'cert-attempt',
  'cert-issuer',
  'predicate-only',
])('API candidate rejects %s before any Docker inspect', (failure) => {
  const f = fixture(failure);
  assert.throws(f.verify);
  assert.ok(!f.calls.some((c) => c[0] === 'docker'));
  if (f.scratch()) assert.ok(!existsSync(f.scratch()));
});
test.each(['image-id', 'image-digest', 'image-source', 'image-root'])(
  'API candidate rejects %s after attestation verification',
  (failure) => {
    const f = fixture(failure);
    assert.throws(f.verify);
    assert.equal(f.calls.filter((c) => c[1] === 'attestation' && c[2] === 'verify').length, 5);
    assert.ok(!existsSync(f.scratch()));
  },
);
test('reject premature canonical era, invalid run identity and missing explicit adapter without external commands', () => {
  const f = fixture(undefined, legacyRepository, canonicalRepository);
  assert.throws(f.verify);
  assert.throws(() =>
    verifyApiArtifact(
      { ...f.r, currentRepository: canonicalRepository, publishRun: f.r.releaseRunId },
      f.bytes,
      f.execute,
    ),
  );
  assert.throws(() =>
    verifyApiArtifact(
      { ...f.r, currentRepository: canonicalRepository, publishRun: '9999999999999999' },
      f.bytes,
      f.execute,
    ),
  );
  assert.throws(() =>
    verifyApiArtifact({ ...f.r, currentRepository: canonicalRepository }, f.bytes),
  );
  assert.deepEqual(f.calls, []);
});
