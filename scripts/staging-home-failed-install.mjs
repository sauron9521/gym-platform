// Read-only failed first-install review. Never clears an approval or starts runtime.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { constants, openSync, fstatSync, closeSync, readSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertFirstInstallClosed,
  hostPaths,
  validateApproval,
  verifyOwnedPath,
  verifyTrustedHomePaths,
} from './staging-home-executor.mjs';
import { collectHomeHostInventory, validateHomeHostInventory } from './staging-home-host.mjs';
import { verifyHomeRecoveryReview } from './staging-home-recovery-gate.mjs';

const project = 'ovranto-staging-home';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function validateFailedInstallSnapshot(snapshot, now = Date.now()) {
  assert.equal(snapshot.lockPresent, false);
  assert.equal(snapshot.pendingApproval, false);
  assert.equal(snapshot.acceptancePresent, false);
  assert.equal(snapshot.edgePresent, false);
  assert.equal(snapshot.caddyActive, false);
  assert.ok(Array.isArray(snapshot.tables));
  assert.ok(
    snapshot.tables.every((t) => t && typeof t.family === 'string' && typeof t.name === 'string'),
  );
  assert.ok(
    !snapshot.tables.some(
      (t) =>
        t.family === 'inet' &&
        (t.name === 'ovranto_staging_home' || t.name.startsWith('ovranto_a23_')),
    ),
    'Staging firewall requires independent incident assessment',
  );
  validateHomeHostInventory(snapshot.inventory);
  assert.ok(
    Buffer.isBuffer(snapshot.consumed) &&
      snapshot.consumed.length > 0 &&
      snapshot.consumed.length <= 16_384,
  );
  const approval = JSON.parse(snapshot.consumed.toString('utf8'));
  const issued = Date.parse(approval.issuedAt);
  // This is historical evidence, not a live authorization. Expired records
  // remain reviewable, but malformed or future-dated records do not.
  assert.ok(Number.isFinite(issued) && issued <= now);
  validateApproval(approval, approval.request, issued);
  return {
    schemaVersion: 1,
    project,
    status: 'EMPTY_TARGET_REVIEW_CANDIDATE',
    consumedApprovalSha256: digest(snapshot.consumed),
    sourceSha: approval.request.release.target.sourceSha,
    originalFailureCause: 'UNKNOWN',
    deploymentAuthorized: false,
    archiveAuthorized: false,
    retryAuthorized: false,
  };
}

function present(path) {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return false;
  }
}

function readConsumed() {
  const path = join(hostPaths.private, 'install-consumed.json');
  verifyOwnedPath(path, 'file');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    assert.ok(
      info.isFile() &&
        info.uid === 0 &&
        info.nlink === 1 &&
        (info.mode & 0o7777) === 0o600 &&
        info.size > 0 &&
        info.size <= 16_384,
    );
    const bytes = Buffer.alloc(16_385);
    const length = readSync(fd, bytes, 0, bytes.length, 0);
    assert.equal(length, info.size);
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function safeRead(binary, args) {
  verifyOwnedPath(binary, 'executable');
  return execFileSync(binary, args, {
    env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C' },
    encoding: 'utf8',
    timeout: 20_000,
    maxBuffer: 2 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function closedSnapshot() {
  verifyTrustedHomePaths();
  assertFirstInstallClosed();
  return {
    lockPresent: present(hostPaths.lock),
    pendingApproval: present(join(hostPaths.private, 'install-approved.json')),
    acceptancePresent: present(join(hostPaths.private, 'local-acceptance.json')),
    edgePresent: present('/run/ovranto-staging-home-edge'),
  };
}

export function inspectFailedHomeInstall() {
  const closed = closedSnapshot();
  assert.ok(Object.values(closed).every((v) => v === false));
  const consumed = readConsumed();
  for (const binary of ['/usr/bin/findmnt', '/usr/bin/ss', '/usr/bin/ip', '/usr/bin/systemctl'])
    verifyOwnedPath(binary, 'executable');
  const tables = JSON.parse(safeRead('/usr/sbin/nft', ['-j', 'list', 'tables']))
    .nftables.filter((item) => item.table)
    .map((item) => item.table);
  const caddy = safeRead('/usr/bin/systemctl', [
    'show',
    '--property=ActiveState',
    '--value',
    'caddy.service',
  ]);
  assert.equal(caddy, 'inactive');
  const result = validateFailedInstallSnapshot({
    ...closed,
    consumed,
    tables,
    caddyActive: false,
    inventory: collectHomeHostInventory(),
  });
  const approval = JSON.parse(consumed.toString('utf8'));
  verifyHomeRecoveryReview(approval.request.release, {
    guard: verifyTrustedHomePaths,
    verifyPath: verifyOwnedPath,
    privateDirectory: hostPaths.private,
  });
  assert.deepEqual(closedSnapshot(), closed);
  assert.equal(digest(readConsumed()), result.consumedApprovalSha256);
  return { ...result, recoveryReviewValid: true, remoteIngressVerified: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.deepEqual(process.argv.slice(2), ['review-local']);
    process.stdout.write(JSON.stringify(inspectFailedHomeInstall()) + '\n');
  } catch {
    process.stderr.write(
      'Failed-install review rejected; preserve state and inspect independently.\n',
    );
    process.exitCode = 1;
  }
}
