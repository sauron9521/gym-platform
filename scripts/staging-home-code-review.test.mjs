import assert from 'node:assert/strict';
import { test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateCodeTreeListing, localCodeReview } from './staging-home-code-review.mjs';

test('tree policy rejects symlinks, submodules, path traversal and duplicate entries', () => {
  const blob = 'a'.repeat(40);
  const entry = (path, mode = '100644') => mode + ' blob ' + blob + '\t' + path + '\0';
  const good = entry('scripts/tool.mjs') + entry('infra/config.yml');
  assert.equal(validateCodeTreeListing(Buffer.from(good)), 2);
  for (const extra of [
    entry('scripts/link', '120000'),
    entry('scripts/submodule', '160000'),
    entry('scripts/../other'),
    entry('scripts//other'),
    entry('scripts/tool.mjs'),
    entry('other/tool'),
  ])
    assert.throws(() => validateCodeTreeListing(Buffer.from(good + extra)));
});

test('real Git archive comparison and forward-only history, without extraction', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ovranto-code-review-test-'));
  try {
    const git = (...args) =>
      execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    git('init', '-q');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.test');
    mkdirSync(join(dir, 'scripts'));
    mkdirSync(join(dir, 'infra'));
    writeFileSync(join(dir, 'scripts/tool.mjs'), 'first');
    writeFileSync(join(dir, 'infra/config.yml'), 'fixture');
    git('add', '.');
    git('commit', '-qm', 'initial');
    const current = git('rev-parse', 'HEAD').toString().trim();
    writeFileSync(join(dir, 'scripts/tool.mjs'), 'second');
    git('commit', '-qam', 'forward');
    const target = git('rev-parse', 'HEAD').toString().trim();
    const archive = git(
      '-c',
      'tar.umask=0002',
      'archive',
      '--format=tar',
      target,
      'scripts',
      'infra',
    );
    const result = localCodeReview(dir, { current, target, archive });
    assert.equal(result.trackedFiles, 2);
    assert.equal(result.forwardLineageVerified, true);
    assert.equal(result.archiveMatchesSource, true);
    assert.equal(result.installationAuthorized, false);
    const tampered = Buffer.from(archive);
    tampered[0] ^= 1;
    assert.throws(() => localCodeReview(dir, { current, target, archive: tampered }));
    assert.throws(() => localCodeReview(dir, { current: target, target: current, archive }));
    assert.throws(() => localCodeReview(dir, { current: target, target, archive }));
    git('checkout', '-q', '--detach', current);
    writeFileSync(join(dir, 'infra/config.yml'), 'divergent');
    git('commit', '-qam', 'divergent');
    const other = git('rev-parse', 'HEAD').toString().trim();
    assert.throws(() => localCodeReview(dir, { current: target, target: other, archive }));
    git('checkout', '-q', '--detach', target);
    symlinkSync('tool.mjs', join(dir, 'scripts/link'));
    git('add', '.');
    git('commit', '-qm', 'unsupported member');
    const unsafe = git('rev-parse', 'HEAD').toString().trim();
    const unsafeArchive = git(
      '-c',
      'tar.umask=0002',
      'archive',
      '--format=tar',
      unsafe,
      'scripts',
      'infra',
    );
    assert.throws(() =>
      localCodeReview(dir, { current: target, target: unsafe, archive: unsafeArchive }),
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
});
