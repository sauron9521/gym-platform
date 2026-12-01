import assert from 'node:assert/strict';
import { test } from 'vitest';
import { classifyDeploymentFailure } from './deployment-recovery-policy.mjs';
import { components } from './full-stack-release.mjs';

const release = (source, offset) => ({
  sourceSha: source.repeat(40),
  images: Object.fromEntries(
    components.map((c, i) => [
      c,
      'ghcr.io/sauron9521/gym-platform-full-stack-' +
        c +
        '@sha256:' +
        (i + offset).toString(16).repeat(64),
    ]),
  ),
});
function fixture() {
  const previous = release('a', 1);
  const target = release('b', 7);
  const databaseFingerprint = 'c'.repeat(64);
  return {
    stage: 'api',
    integrity: 'healthy',
    security: 'healthy',
    databaseState: 'target-schema',
    previous,
    target,
    databaseFingerprint,
    previousVerified: true,
    targetVerified: true,
    backupVerified: true,
    ownerApproved: true,
    compatibility: {
      result: 'passed',
      previous: structuredClone(previous),
      target: structuredClone(target),
      databaseFingerprint,
      previousRuntimeOnObservedSchema: true,
      criticalReadWritePassed: true,
      clientCompatibilityPassed: true,
    },
  };
}
function check(input, action, reason) {
  const decision = classifyDeploymentFailure(input);
  assert.deepEqual(decision, {
    action,
    reason,
    automaticRuntimeRollback: false,
    automaticDatabaseRollback: false,
    automaticDatabaseRestore: false,
    rolloutMayContinue: false,
    productionApproved: false,
  });
}
test('unknown failure fails closed', () => {
  for (const input of [undefined, {}, { stage: 'unknown' }])
    check(input, 'freeze', 'unknown-failure-stage');
});
test.each(['preflight', 'dependencies'])(
  'failure before migration at %s preserves existing runtime without changes',
  (stage) => {
    check(
      { ...fixture(), stage, databaseState: 'unchanged' },
      'preserve-existing',
      'stop-before-migration-no-runtime-replacement',
    );
    check({ ...fixture(), stage }, 'freeze', 'unexpected-database-state');
  },
);
test('failed migration is uncertain even when caller claims unchanged database', () => {
  for (const databaseState of ['unchanged', 'target-schema', 'unknown'])
    check(
      { ...fixture(), stage: 'migration', databaseState },
      'freeze',
      'database-state-requires-assessment',
    );
});
test('unknown database state or integrity/security incident prevents rollback', () => {
  check({ ...fixture(), databaseState: 'unknown' }, 'freeze', 'database-state-requires-assessment');
  for (const change of [
    { integrity: 'unknown' },
    { integrity: 'corrupt' },
    { security: 'incident' },
    { security: undefined },
  ])
    check({ ...fixture(), ...change }, 'freeze', 'integrity-or-security-incident-or-unknown');
});
test.each(['api', 'frontend', 'post-cutover'])(
  'exact compatible evidence at %s permits manual review only',
  (stage) => {
    check(
      { ...fixture(), stage, ownerApproved: false },
      'await-owner',
      'runtime-only-rollback-review-required',
    );
    check(
      { ...fixture(), stage },
      'review-runtime-only-rollback',
      'exact-compatible-pair-and-owner-review',
    );
  },
);
test('invalid release pair is refused', () => {
  for (const mutate of [
    (x) => {
      x.target = structuredClone(x.previous);
    },
    (x) => {
      x.previous.images.runtime = 'latest';
    },
    (x) => {
      x.previous.images.runtime = x.previous.images.admin;
    },
    (x) => {
      x.previous.images.runtime = x.target.images.runtime;
    },
    (x) => {
      delete x.previous.images.migrate;
    },
    (x) => {
      x.target.images.extra = x.target.images.web;
    },
    (x) => {
      x.previous.images.admin = x.previous.images.admin.replace('sauron9521', 'other');
    },
    (x) => {
      x.previous.sourceSha = 'bad';
    },
    (x) => {
      x.target.images.admin =
        x.target.images.admin.split('@')[0] + '@' + x.target.images.web.split('@')[1];
    },
  ]) {
    const x = fixture();
    mutate(x);
    check(x, 'freeze', 'invalid-release-pair');
  }
});
test('missing, stale or mismatched verification/compatibility assertions prevent rollback', () => {
  for (const mutate of [
    (x) => {
      x.previousVerified = false;
    },
    (x) => {
      x.targetVerified = 'true';
    },
    (x) => {
      x.backupVerified = undefined;
    },
    (x) => {
      x.databaseFingerprint = 'bad';
    },
    (x) => {
      x.databaseFingerprint = 'd'.repeat(64);
    },
    (x) => {
      delete x.compatibility;
    },
    (x) => {
      x.compatibility.result = 'failed';
    },
    (x) => {
      x.compatibility.previous = structuredClone(x.target);
    },
    (x) => {
      x.compatibility.target.images.web = x.previous.images.web;
    },
    (x) => {
      x.compatibility.previousRuntimeOnObservedSchema = false;
    },
    (x) => {
      x.compatibility.criticalReadWritePassed = false;
    },
    (x) => {
      x.compatibility.clientCompatibilityPassed = undefined;
    },
  ]) {
    const x = fixture();
    mutate(x);
    check(x, 'freeze', 'missing-or-mismatched-compatibility-evidence');
  }
});
test('owner approval is explicit and never grants deployment authority', () => {
  for (const ownerApproved of [undefined, false, 'true', 1])
    check({ ...fixture(), ownerApproved }, 'await-owner', 'runtime-only-rollback-review-required');
});

test('cross-era recovery review requires explicit current identity and matching evidence, never automatic rollback', () => {
  const canonical = 'sauron9521/ovranto';
  const change = (r) =>
    Object.fromEntries(
      Object.entries(r.images).map(([c, ref]) => [
        c,
        ref.replace('sauron9521/gym-platform', canonical),
      ]),
    );
  for (const previousCanonical of [false, true]) {
    const x = fixture();
    x.target.images = change(x.target);
    if (previousCanonical) x.previous.images = change(x.previous);
    x.compatibility.previous = structuredClone(x.previous);
    x.compatibility.target = structuredClone(x.target);
    check(x, 'freeze', 'invalid-release-pair');
    x.currentRepository = canonical;
    check(x, 'freeze', 'missing-or-mismatched-compatibility-evidence');
    x.compatibility.currentRepository = canonical;
    check(x, 'review-runtime-only-rollback', 'exact-compatible-pair-and-owner-review');
    check({ ...x, ownerApproved: false }, 'await-owner', 'runtime-only-rollback-review-required');
    x.target.images.admin =
      x.target.images.admin.split('@')[0] + '@' + x.previous.images.runtime.split('@')[1];
    x.compatibility.target = structuredClone(x.target);
    check(x, 'freeze', 'invalid-release-pair');
  }
  const x = fixture();
  x.currentRepository = canonical;
  x.previous.images = change(x.previous);
  check(x, 'freeze', 'invalid-release-pair');
});
