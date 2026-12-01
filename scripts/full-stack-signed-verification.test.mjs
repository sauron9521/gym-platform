import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';
import { verifySignedRelease } from './full-stack-signed-staging.mjs';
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

function fixture(failure) {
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
    repository: { id: 1455816474, full_name: repository },
    head_sha: sha,
    head_branch: 'main',
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    path,
  });
  const calls = [];
  let directory;
  const execute = (command, args) => {
    calls.push([command, ...args]);
    if (command === 'gh' && args[0] === 'api') {
      if (args[1].endsWith('/runs/123'))
        return JSON.stringify({
          ...run(source.runId, source.commit, builder),
          ...(failure === 'builder' ? { conclusion: 'failure' } : {}),
        });
      if (args[1].endsWith('/runs/456'))
        return JSON.stringify({
          ...run(publishRun, publishSha, publisher),
          ...(failure === 'publisher' ? { conclusion: 'failure' } : {}),
        });
      assert.equal(
        args[1],
        'repos/' +
          repository +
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
        repository,
        '--name',
        'full-stack-digests-' + source.commit + '-' + source.runId,
        '--dir',
      ]);
      if (failure === 'download') throw new Error('Synthetic unavailable artifact');
      writeFileSync(join(directory, 'manifest.json'), manifestText);
      const payload = structuredClone(receipt);
      if (failure === 'receipt') payload.manifestSha256 = 'f'.repeat(64);
      writeFileSync(join(directory, 'receipt.json'), JSON.stringify(payload));
      return '';
    }
    if (command === 'gh' && args[0] === 'attestation') {
      const subject = args[2];
      assert.equal(args[1], 'verify');
      const isManifest = subject === join(directory, 'manifest.json');
      const isReceipt = subject === join(directory, 'receipt.json');
      const isImage = Object.values(receipt.images).some((x) => subject === 'oci://' + x.ref);
      assert.ok(isManifest || isReceipt || isImage);
      const predicate = args.at(-1);
      assert.ok(isImage ? [provenance, spdx].includes(predicate) : predicate === provenance);
      assert.deepEqual(args.slice(3), [
        '--repo',
        repository,
        '--signer-workflow',
        repository + '/' + (isManifest ? builder : publisher),
        '--source-ref',
        'refs/heads/main',
        '--source-digest',
        isManifest ? source.commit : publishSha,
        '--predicate-type',
        predicate,
      ]);
      if (
        (failure === 'manifest-signature' && isManifest) ||
        (failure === 'receipt-signature' && isReceipt) ||
        (failure === 'last-sbom' &&
          subject === 'oci://' + receipt.images.admin.ref &&
          predicate === spdx)
      )
        throw new Error('Synthetic attestation rejection');
      return '';
    }
    if (command === 'docker' && args[0] === 'pull') {
      assert.equal(calls.filter((x) => x[0] === 'gh' && x[1] === 'attestation').length, 14);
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
            'org.opencontainers.image.source': 'https://github.com/' + repository,
            'org.ovranto.release.component': c,
            'org.ovranto.release.profile': profile,
          },
        },
      });
    }
    throw new Error('Unexpected command: no service activation is permitted');
  };
  return { execute, calls, receipt, manifest, temporaryDirectory: () => directory };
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
