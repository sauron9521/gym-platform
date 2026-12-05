import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test } from 'vitest';
import { validateFailedInstallSnapshot } from './staging-home-failed-install.mjs';
import { canonicalRepository } from './repository-identity.mjs';

const now = Date.parse('2026-12-05T18:30:00.000Z');
function fixture() {
  const release = (digit, run) => ({
    currentRepository: canonicalRepository,
    artifactRepository: canonicalRepository,
    sourceSha: digit.repeat(40),
    releaseRunId: String(run),
    publishSha: digit.repeat(40),
    publishRun: String(run + 1),
  });
  const approval = {
    schemaVersion: 1,
    project: 'ovranto-staging-home',
    request: {
      confirmation: 'INSTALL_SIGNED_HOME_STAGING',
      directory: '/etc/ovranto/staging-home/inputs',
      release: {
        project: 'ovranto-staging-home',
        confirmation: 'PREPARE_SIGNED_HOME_STAGING',
        previous: release('a', 11),
        target: release('b', 21),
        rollbackRunId: '31',
        rollbackWorkflowSha: 'c'.repeat(40),
      },
    },
    issuedAt: '2026-12-05T16:00:00.000Z',
    expiresAt: '2026-12-05T17:00:00.000Z',
  };
  const mount = { target: '/srv', source: '/dev/test', fstype: 'ext4', 'maj:min': '259:8' };
  return {
    lockPresent: false,
    pendingApproval: false,
    acceptancePresent: false,
    edgePresent: false,
    caddyActive: false,
    tables: [{ family: 'ip', name: 'nat' }],
    consumed: Buffer.from(JSON.stringify(approval)),
    inventory: {
      dockerActive: 'active',
      dockerEnabled: 'enabled',
      dockerRoot: '/srv/docker',
      canonicalDockerRoot: '/srv/docker',
      srvMount: mount,
      dockerMount: mount,
      stagingMount: mount,
      freeBytes: 80 * 1024 ** 3,
      ports: [],
      existingCidrs: [],
      containers: ['gym-platform-local-postgres-1'],
      volumes: [],
      networks: [],
      labeled: { containers: [], volumes: [], networks: [] },
    },
  };
}

test('expired consumed approval remains historical evidence, never deployment authorization', () => {
  const f = fixture();
  const report = validateFailedInstallSnapshot(f, now);
  assert.equal(
    report.consumedApprovalSha256,
    createHash('sha256').update(f.consumed).digest('hex'),
  );
  assert.equal(report.sourceSha, 'b'.repeat(40));
  assert.equal(report.originalFailureCause, 'UNKNOWN');
  for (const key of ['deploymentAuthorized', 'archiveAuthorized', 'retryAuthorized'])
    assert.equal(report[key], false);
  assert.ok(!JSON.stringify(report).includes('INSTALL_SIGNED_HOME_STAGING'));
  assert.ok(!JSON.stringify(report).includes('/etc/ovranto'));
});

test('rejects ongoing operations, acceptance, ingress or pending approval', () => {
  for (const key of [
    'lockPresent',
    'pendingApproval',
    'acceptancePresent',
    'edgePresent',
    'caddyActive',
  ]) {
    const f = fixture();
    f[key] = true;
    assert.throws(() => validateFailedInstallSnapshot(f, now));
  }
});

test('rejects any partial staging resource or scoped firewall', () => {
  for (const key of ['containers', 'volumes', 'networks']) {
    const f = fixture();
    f.inventory[key].push('ovranto-staging-home_leftover');
    assert.throws(() => validateFailedInstallSnapshot(f, now));
    const g = fixture();
    g.inventory.labeled[key].push('unexpected-label');
    assert.throws(() => validateFailedInstallSnapshot(g, now));
  }
  for (const name of ['ovranto_staging_home', 'ovranto_a23_123']) {
    const f = fixture();
    f.tables.push({ family: 'inet', name });
    assert.throws(() => validateFailedInstallSnapshot(f, now));
  }
});

test('rejects malformed, oversized, future-dated or unbound historical approvals', () => {
  for (const bytes of [
    Buffer.alloc(0),
    Buffer.alloc(16_385),
    Buffer.from('{}'),
    Buffer.from('invalid'),
  ]) {
    const f = fixture();
    f.consumed = bytes;
    assert.throws(() => validateFailedInstallSnapshot(f, now));
  }
  for (const modify of [
    (a) => {
      a.issuedAt = '2026-12-05T19:00:00.000Z';
      a.expiresAt = '2026-12-05T20:00:00.000Z';
    },
    (a) => {
      a.request.confirmation = 'NO';
    },
    (a) => {
      a.expiresAt = '2026-12-07T20:00:00.000Z';
    },
  ]) {
    const f = fixture();
    const a = JSON.parse(f.consumed);
    modify(a);
    f.consumed = Buffer.from(JSON.stringify(a));
    assert.throws(() => validateFailedInstallSnapshot(f, now));
  }
});

test('CLI rejects arbitrary arguments and untrusted checkout without printing raw errors', () => {
  for (const args of [[], ['review-local'], ['review-local', '/tmp/other'], ['retry-local']]) {
    const result = spawnSync(
      process.execPath,
      ['scripts/staging-home-failed-install.mjs', ...args],
      {
        encoding: 'utf8',
        timeout: 10_000,
      },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(
      result.stderr,
      'Failed-install review rejected; preserve state and inspect independently.\n',
    );
  }
});
