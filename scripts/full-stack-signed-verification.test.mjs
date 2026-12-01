import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';
import { verifySignedRelease, verifyArtifactRelease } from './full-stack-signed-staging.mjs';
import {
  identity,
  components,
  tags,
  targets,
  builder,
  publisher,
  platform,
  profile,
  baseImage,
} from './full-stack-release.mjs';

const repository = 'sauron9521/gym-platform';
const source = identity(repository, 'a'.repeat(40), '123');
const publishSha = 'b'.repeat(40);
const publishRun = '456';
const env = {
  GITHUB_REF: 'refs/heads/main',
  CONFIRM_STAGING: 'RUN_SIGNED_FULL_STACK_REHEARSAL',
  GITHUB_REPOSITORY: repository,
  SOURCE_SHA: source.commit,
  RELEASE_RUN_ID: source.runId,
  PUBLISH_SHA: publishSha,
  PUBLISH_RUN_ID: publishRun,
};
const provenance = 'https://slsa.dev/provenance/v1';
const spdx = 'https://spdx.dev/Document/v2.3';

function fixture(failure, currentRepository = repository, artifactRepository = repository) {
  const source = identity(artifactRepository, 'a'.repeat(40), '123');
  const current = { id: 1455816474, full_name: currentRepository };
  const request = {
    currentRepository,
    artifactRepository,
    sourceSha: source.commit,
    releaseRunId: source.runId,
    publishSha,
    publishRun,
  };
  const historical = currentRepository !== artifactRepository;
  const manifest = {
    schemaVersion: 1,
    source,
    platform,
    profile,
    baseImage,
    images: Object.fromEntries(
      components.map((c, i) => [
        c,
        {
          tag: tags(source)[c],
          id: 'sha256:' + String(i + 1).repeat(64),
        },
      ]),
    ),
    archive: { filename: 'images.tar.gz', sha256: 'e'.repeat(64), bytes: 123 },
  };
  const manifestText = JSON.stringify(manifest);
  const receipt = {
    schemaVersion: 1,
    source,
    platform,
    profile,
    manifestSha256: createHash('sha256').update(manifestText).digest('hex'),
    publication: {
      commit: publishSha,
      runId: publishRun,
      workflow: publisher,
      ref: 'refs/heads/main',
    },
    images: Object.fromEntries(
      components.map((c, i) => [
        c,
        {
          ref: targets(source)[c].split(':')[0] + '@sha256:' + String(i + 1).repeat(64),
          id: manifest.images[c].id,
        },
      ]),
    ),
  };
  const run = (id, sha, path) => ({
    id: Number(id),
    repository: current,
    head_sha: sha,
    head_branch: 'main',
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    path,
  });
  const calls = [];
  let directory;
  const execute = (command, args, cwd) => {
    calls.push([command, ...args]);
    if (command === 'gh' && args[0] === 'api') {
      if (args[1] === 'repos/' + currentRepository)
        return JSON.stringify(failure === 'current-repository' ? { ...current, id: 1 } : current);
      assert.ok(args[1].startsWith('repos/' + currentRepository + '/'));
      if (args[1].endsWith('/runs/123'))
        return JSON.stringify({
          ...run(source.runId, source.commit, builder),
          ...(failure === 'builder' ? { conclusion: 'failure' } : {}),
          ...(failure === 'builder-repository' ? { repository: { ...current, id: 1 } } : {}),
        });
      if (args[1].endsWith('/runs/456'))
        return JSON.stringify({
          ...run(publishRun, publishSha, publisher),
          ...(failure === 'publisher' ? { conclusion: 'failure' } : {}),
          ...(failure === 'publisher-era'
            ? {
                repository: {
                  ...current,
                  full_name: currentRepository === repository ? 'sauron9521/ovranto' : repository,
                },
              }
            : {}),
        });
      assert.equal(
        args[1],
        'repos/' +
          currentRepository +
          '/actions/workflows/ci.yml/runs?head_sha=' +
          source.commit +
          '&branch=main&event=push&per_page=100',
      );
      const ci = { ...run('100', source.commit, '.github/workflows/ci.yml'), event: 'push' };
      return JSON.stringify({
        workflow_runs: failure === 'ci' ? [ci, { ...ci, id: 101, conclusion: 'failure' }] : [ci],
      });
    }
    if (command === 'gh' && args[0] === 'run') {
      directory = args.at(-1);
      assert.deepEqual(args.slice(0, -1), [
        'run',
        'download',
        publishRun,
        '--repo',
        currentRepository,
        '--name',
        'full-stack-digests-' + source.commit + '-' + source.runId,
        '--dir',
      ]);
      if (failure === 'download') throw new Error('Synthetic unavailable artifact');
      writeFileSync(join(directory, 'manifest.json'), manifestText);
      const payload = structuredClone(receipt);
      if (failure === 'receipt') payload.manifestSha256 = 'f'.repeat(64);
      if (failure === 'receipt-era')
        payload.source.repository =
          artifactRepository === repository ? 'sauron9521/ovranto' : repository;
      if (failure === 'mixed-images')
        payload.images.admin.ref = payload.images.admin.ref.replace(
          artifactRepository,
          artifactRepository === repository ? 'sauron9521/ovranto' : repository,
        );
      writeFileSync(join(directory, 'receipt.json'), JSON.stringify(payload));
      return '';
    }
    if (command === 'gh' && args[0] === 'attestation') {
      const subject = args[2];
      if (args[1] === 'download') {
        assert.ok(historical);
        assert.ok(cwd.startsWith(directory + '/attestation-'));
        assert.deepEqual(args.slice(3, 6), ['--repo', currentRepository, '--predicate-type']);
        if (failure === 'bundle-download') throw new Error('Synthetic unavailable bundle');
        const file =
          failure === 'bundle-name' ? 'unexpected.jsonl' : 'sha256:' + 'a'.repeat(64) + '.jsonl';
        writeFileSync(join(cwd, file), 'fixture-only');
        return '';
      }
      assert.equal(args[1], 'verify');
      const isManifest = subject === join(directory, 'manifest.json');
      const isReceipt = subject === join(directory, 'receipt.json');
      const isImage = Object.values(receipt.images).some((x) => subject === 'oci://' + x.ref);
      assert.ok(isManifest || isReceipt || isImage);
      const predicate = args[args.indexOf('--predicate-type') + 1];
      assert.ok(isImage ? [provenance, spdx].includes(predicate) : predicate === provenance);
      assert.deepEqual(args.slice(3, 13), [
        '--repo',
        artifactRepository,
        '--signer-workflow',
        artifactRepository + '/' + (isManifest ? builder : publisher),
        '--source-ref',
        'refs/heads/main',
        '--source-digest',
        isManifest ? source.commit : publishSha,
        '--predicate-type',
        predicate,
      ]);
      if (currentRepository !== repository) {
        assert.deepEqual(args.slice(-2), ['--format', 'json']);
        if (historical) {
          assert.equal(args[13], '--bundle');
          assert.equal(readFileSync(args[14], 'utf8'), 'fixture-only');
        } else {
          assert.equal(args.length, 15);
        }
      } else {
        assert.equal(args.length, 13);
      }
      if (
        (failure === 'manifest-signature' && isManifest) ||
        (failure === 'receipt-signature' && isReceipt) ||
        (failure === 'last-sbom' &&
          subject === 'oci://' + receipt.images.admin.ref &&
          predicate === spdx)
      )
        throw new Error('Synthetic attestation rejection');
      if (currentRepository === repository) return '';
      const base = 'https://github.com/' + artifactRepository;
      const signer = base + '/' + (isManifest ? builder : publisher) + '@refs/heads/main';
      const cert = {
        sourceRepositoryIdentifier: '1455816474',
        issuer: 'https://token.actions.githubusercontent.com',
        sourceRepositoryURI: base,
        sourceRepositoryDigest: isManifest ? source.commit : publishSha,
        sourceRepositoryRef: 'refs/heads/main',
        buildSignerURI: signer,
        subjectAlternativeName: { type: 'URI', value: signer },
        runInvocationURI:
          base + '/actions/runs/' + (isManifest ? source.runId : publishRun) + '/attempts/1',
      };
      const mutations = {
        'cert-id': { sourceRepositoryIdentifier: '1' },
        'cert-missing': { sourceRepositoryIdentifier: undefined },
        'cert-uri': { sourceRepositoryURI: 'https://github.com/attacker/ovranto' },
        'cert-ref': { sourceRepositoryRef: 'refs/heads/feature' },
        'cert-sha': { sourceRepositoryDigest: 'f'.repeat(40) },
        'cert-signer': { buildSignerURI: signer.replace('.yml', '-other.yml') },
        'cert-san': {
          subjectAlternativeName: { type: 'URI', value: 'https://github.com/attacker/repo' },
        },
        'cert-run': { runInvocationURI: base + '/actions/runs/999/attempts/1' },
        'cert-attempt': {
          runInvocationURI: cert.runInvocationURI.replace('/attempts/1', '/attempts/0'),
        },
        'cert-issuer': { issuer: 'https://attacker.example' },
      };
      if (failure === 'certificate-absent')
        return JSON.stringify([{ verificationResult: { statement: { predicate: cert } } }]);
      if (failure === 'certificate-empty') return '[]';
      return JSON.stringify([
        { verificationResult: { signature: { certificate: { ...cert, ...mutations[failure] } } } },
      ]);
    }
    if (command === 'docker' && args[0] === 'pull') {
      assert.equal(
        calls.filter((x) => x[0] === 'gh' && x[1] === 'attestation' && x[2] === 'verify').length,
        14,
      );
      assert.deepEqual(args.slice(0, 3), ['pull', '--platform', platform]);
      assert.ok(Object.values(receipt.images).some((x) => x.ref === args[3]));
      if (failure === 'pull') throw new Error('Synthetic pull failure');
      return '';
    }
    if (command === 'docker' && args[0] === 'image') {
      assert.deepEqual(args.slice(0, 2), ['image', 'inspect']);
      assert.deepEqual(args.slice(3), ['--format', '{{json .}}']);
      const c = components.find((name) => receipt.images[name].ref === args[2]);
      assert.ok(c);
      return JSON.stringify({
        Id: manifest.images[c].id,
        Os: 'linux',
        Architecture: 'amd64',
        RepoDigests: failure === 'digest' && c === 'runtime' ? [] : [receipt.images[c].ref],
        Config: {
          User: failure === 'identity' && c === 'admin' ? 'root' : 'node',
          Labels: {
            'org.opencontainers.image.revision': source.commit,
            'org.opencontainers.image.source': 'https://github.com/' + artifactRepository,
            'org.ovranto.release.component': c,
            'org.ovranto.release.profile': profile,
          },
        },
      });
    }
    throw new Error('Unexpected command: no service activation is permitted');
  };
  return {
    execute,
    calls,
    receipt,
    manifest,
    request,
    source,
    temporaryDirectory: () => directory,
  };
}

test('reusable verifier returns only fully verified receipt and manifest, without starting services', async () => {
  const f = fixture();
  const result = await verifySignedRelease(env, f.execute);
  assert.deepEqual(result, { source, manifest: f.manifest, receipt: f.receipt });
  const attestations = f.calls.filter((x) => x[0] === 'gh' && x[1] === 'attestation');
  assert.equal(attestations.length, 14);
  assert.deepEqual(
    attestations.slice(2).map((x) => [x[3], x.at(-1)]),
    components.flatMap((c) =>
      [provenance, spdx].map((p) => ['oci://' + f.receipt.images[c].ref, p]),
    ),
  );
  assert.equal(f.calls.filter((x) => x[0] === 'docker' && x[1] === 'pull').length, 6);
  assert.equal(f.calls.filter((x) => x[0] === 'docker' && x[1] === 'image').length, 6);
  assert.ok(!existsSync(f.temporaryDirectory()));
});

test('authorization fails before external commands', async () => {
  const f = fixture();
  await assert.rejects(
    verifySignedRelease({ ...env, CONFIRM_STAGING: 'NO_STAGING_RUN' }, f.execute),
  );
  assert.deepEqual(f.calls, []);
});

test.each([
  'builder',
  'publisher',
  'ci',
  'download',
  'manifest-signature',
  'receipt-signature',
  'receipt',
  'last-sbom',
])('verification failure %s refuses every image pull', async (failure) => {
  const f = fixture(failure);
  await assert.rejects(verifySignedRelease(env, f.execute));
  assert.ok(!f.calls.some((x) => x[0] === 'docker'));
  if (f.temporaryDirectory()) assert.ok(!existsSync(f.temporaryDirectory()));
});

test.each(['pull', 'digest', 'identity'])(
  'image failure %s returns no verified release',
  async (failure) => {
    const f = fixture(failure);
    await assert.rejects(verifySignedRelease(env, f.execute));
    assert.ok(!existsSync(f.temporaryDirectory()));
    assert.ok(f.calls.some((x) => x[0] === 'docker'));
  },
);

const canonical = 'sauron9521/ovranto';

test.each([repository, canonical])(
  'candidate verifier preserves exact %s signer and image family under canonical current metadata',
  async (era) => {
    const f = fixture(undefined, canonical, era);
    const result = await verifyArtifactRelease(f.request, f.execute);
    assert.deepEqual(result, { source: f.source, manifest: f.manifest, receipt: f.receipt });
    const verifies = f.calls.filter(
      (x) => x[0] === 'gh' && x[1] === 'attestation' && x[2] === 'verify',
    );
    const downloads = f.calls.filter(
      (x) => x[0] === 'gh' && x[1] === 'attestation' && x[2] === 'download',
    );
    assert.equal(verifies.length, 14);
    assert.equal(downloads.length, era === repository ? 14 : 0);
    for (const call of verifies) assert.equal(call[5], era);
    for (const call of downloads) assert.equal(call[5], canonical);
    assert.equal(f.calls.filter((x) => x[0] === 'docker' && x[1] === 'pull').length, 6);
    assert.ok(!existsSync(f.temporaryDirectory()));
  },
);

test.each([
  'current-repository',
  'builder-repository',
  'publisher-era',
  'ci',
  'download',
  'bundle-download',
  'bundle-name',
  'manifest-signature',
  'receipt-signature',
  'receipt-era',
  'mixed-images',
  'cert-id',
  'cert-missing',
  'cert-uri',
  'cert-ref',
  'cert-sha',
  'cert-signer',
  'cert-san',
  'cert-run',
  'cert-attempt',
  'cert-issuer',
  'certificate-absent',
  'certificate-empty',
  'last-sbom',
])('historical verifier fails closed before pulls on %s', async (failure) => {
  const f = fixture(failure, canonical, repository);
  await assert.rejects(verifyArtifactRelease(f.request, f.execute));
  assert.ok(!f.calls.some((x) => x[0] === 'docker'));
  if (f.temporaryDirectory()) assert.ok(!existsSync(f.temporaryDirectory()));
});

test('candidate request cannot select a future era while legacy is current or bypass hosted gate', async () => {
  const f = fixture(undefined, repository, canonical);
  await assert.rejects(verifyArtifactRelease(f.request, f.execute));
  await assert.rejects(
    verifyArtifactRelease({ ...f.request, currentRepository: 'attacker/ovranto' }, f.execute),
  );
  await assert.rejects(
    verifySignedRelease({ ...env, GITHUB_REPOSITORY: canonical }, f.execute),
    /cutover NO-GO/,
  );
  assert.deepEqual(f.calls, []);
});
