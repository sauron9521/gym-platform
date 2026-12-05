import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readFileSync, mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildCodeManifest,
  verifyCodeManifest,
  verifySignedCodeBundle,
  main,
  workflow,
} from './staging-home-code-bundle.mjs';

const identity = { commit: 'a'.repeat(40), runId: '12345', runAttempt: 2 };
const archive = Buffer.from('synthetic archive bytes, never executed');
const manifest = () => buildCodeManifest(identity, archive);

test('code package binds exact source and archive digest without authorizing installation', () => {
  const result = verifyCodeManifest(manifest(), identity, archive);
  assert.equal(result.sourceSha, identity.commit);
  assert.equal(result.contentVerified, true);
  assert.equal(result.installationAuthorized, false);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.signatureVerified, undefined);
});

test('rejects archive tampering, unexpected fields and source or attempt drift', () => {
  assert.throws(() => verifyCodeManifest(manifest(), identity, Buffer.from('changed')));
  for (const change of [
    (m) => {
      m.source.commit = 'b'.repeat(40);
    },
    (m) => {
      m.source.runAttempt = 1;
    },
    (m) => {
      m.source.repositoryId = 1;
    },
    (m) => {
      m.source.workflow = '.github/workflows/other.yml';
    },
    (m) => {
      m.archive.filename = '../other.tar';
    },
    (m) => {
      m.installationAuthorized = true;
    },
  ]) {
    const m = manifest();
    change(m);
    assert.throws(() => verifyCodeManifest(m, identity, archive));
  }
  assert.throws(() => buildCodeManifest({ ...identity, runAttempt: 0 }, archive));
  assert.throws(() => buildCodeManifest(identity, Buffer.alloc(0)));
});

test('signature verification must precede manifest validation and bind identical bytes', () => {
  const bytes = Buffer.from(JSON.stringify(manifest()));
  let called = 0;
  const result = verifySignedCodeBundle(identity, bytes, archive, (actual, expected) => {
    called++;
    assert.deepEqual(actual, bytes);
    assert.deepEqual(expected, identity);
  });
  assert.equal(called, 1);
  assert.equal(result.signatureVerified, true);
  assert.equal(result.installationAuthorized, false);
  assert.throws(
    () =>
      verifySignedCodeBundle(identity, bytes, archive, () => {
        throw new Error('unverified signature');
      }),
    /unverified signature/,
  );
  assert.throws(
    () =>
      verifySignedCodeBundle(identity, Buffer.from('{}'), archive, () => {
        throw new Error('signature checked before parse');
      }),
    /signature checked before parse/,
  );
});

test('local packaging refuses overwrite and symlinked archive', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ovranto-bundle-test-'));
  try {
    const args = ['create', identity.commit, identity.runId, String(identity.runAttempt), dir];
    const path = join(dir, 'installer-code.tar');
    const fixture = join(dir, 'fixture');
    writeFileSync(fixture, archive);
    symlinkSync(fixture, path);
    assert.throws(() => main(args));
    rmSync(path);
    writeFileSync(path, archive);
    assert.equal(main(args).manifestCreated, true);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')), manifest());
    assert.throws(() => main(args));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('workflow is manual, main-only, CI-gated, signed and does not deploy', () => {
  const source = readFileSync(new URL('../' + workflow, import.meta.url), 'utf8');
  assert.match(source, /^on:\n  workflow_dispatch:/m);
  assert.match(source, /github.ref == 'refs\/heads\/main'/);
  assert.match(source, /require-release-ci\.sh/);
  assert.match(source, /git -c tar\.umask=0002 archive --format=tar/);
  assert.match(source, /actions\/attest@v4/);
  assert.match(source, /subject-path: code-bundle\/manifest.json/);
  assert.match(source, /persist-credentials: false/);
  assert.doesNotMatch(
    source,
    /pull_request:|self-hosted|packages: write|docker (run|compose|push)|sudo /,
  );
});
