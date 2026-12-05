// Offline source comparison only. Never extracts, installs or executes a package.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const sha = /^[a-f0-9]{40}$/;
const maxArchive = 32 * 1024 * 1024;

function assertCommit(value) {
  assert.equal(typeof value, 'string');
  assert.match(value, sha);
}

export function validateCodeTreeListing(bytes) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= maxArchive);
  const listing = bytes.toString('utf8');
  assert.ok(listing.endsWith('\0'));
  const seen = new Set();
  for (const entry of listing.slice(0, -1).split('\0')) {
    const match =
      /^(100644|100755) blob ([a-f0-9]{40})\t((?:scripts|infra)\/[A-Za-z0-9_./-]+)$/.exec(entry);
    assert.ok(match, 'Unexpected tracked code member');
    const path = match[3];
    assert.ok(path.split('/').every((part) => part && part !== '.' && part !== '..'));
    assert.ok(!seen.has(path), 'Duplicate code member');
    seen.add(path);
  }
  assert.ok([...seen].some((p) => p.startsWith('scripts/')));
  assert.ok([...seen].some((p) => p.startsWith('infra/')));
  return seen.size;
}

export function reviewCodeArchive({ current, target, archive }, git) {
  assertCommit(current);
  assertCommit(target);
  assert.notEqual(current, target, 'Same revision is not a forward update');
  assert.ok(Buffer.isBuffer(archive) && archive.length > 0 && archive.length <= maxArchive);
  for (const commit of [current, target]) {
    assert.equal(git(['cat-file', '-t', commit]).toString('utf8').trim(), 'commit');
  }
  // A shallow or incomplete local repository may reject valid lineage; never
  // infer a forward transition from timestamps, run numbers or SHA ordering.
  git(['merge-base', '--is-ancestor', current, target]);
  const files = validateCodeTreeListing(
    git(['ls-tree', '-r', '-z', '--full-tree', target, 'scripts', 'infra']),
  );
  // Independently reproduce the exact archive from trusted local Git objects.
  // No parser or extractor receives the downloaded archive.
  const expected = git([
    '-c',
    'tar.umask=0002',
    'archive',
    '--format=tar',
    target,
    'scripts',
    'infra',
  ]);
  assert.ok(
    Buffer.isBuffer(expected) && expected.equals(archive),
    'Archive differs from reviewed Git source',
  );
  return {
    currentSourceSha: current,
    targetSourceSha: target,
    trackedFiles: files,
    forwardLineageVerified: true,
    archiveMatchesSource: true,
    installationAuthorized: false,
    deploymentAuthorized: false,
  };
}

export function localCodeReview(repository, request) {
  const cwd = resolve(repository);
  const git = (args) =>
    execFileSync('git', ['--no-replace-objects', ...args], {
      cwd,
      env: {
        PATH: process.env.PATH,
        LANG: 'C',
        LC_ALL: 'C',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null',
      },
      timeout: 30_000,
      maxBuffer: maxArchive,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  return reviewCodeArchive(request, git);
}
