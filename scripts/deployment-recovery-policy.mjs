// Pure, advisory failure classification. Never executes a rollback or migration.
// All observations and evidence must be independently verified by a future caller.
import { isDeepStrictEqual } from 'node:util';
import { validateForwardDigestPair } from './full-stack-digest-identity.mjs';
import { legacyRepository } from './repository-identity.mjs';

const stages = ['preflight', 'dependencies', 'migration', 'api', 'frontend', 'post-cutover'];
const hash = /^[a-f0-9]{64}$/;
const sha = /^[a-f0-9]{40}$/;
// Caller-provided current repository identity is advisory context only.
function validReleasePair(previous, target, currentRepository) {
  if (
    typeof previous?.sourceSha !== 'string' ||
    !sha.test(previous.sourceSha) ||
    typeof target?.sourceSha !== 'string' ||
    !sha.test(target.sourceSha) ||
    previous.sourceSha === target.sourceSha
  )
    return false;
  try {
    validateForwardDigestPair(previous.images, target.images, currentRepository);
    return true;
  } catch {
    return false;
  }
}

function result(action, reason) {
  return {
    action,
    reason,
    automaticRuntimeRollback: false,
    automaticDatabaseRollback: false,
    automaticDatabaseRestore: false,
    rolloutMayContinue: false,
    productionApproved: false,
  };
}

export function classifyDeploymentFailure(input) {
  if (!input || !stages.includes(input.stage)) return result('freeze', 'unknown-failure-stage');
  if (input.integrity !== 'healthy' || input.security !== 'healthy')
    return result('freeze', 'integrity-or-security-incident-or-unknown');

  // An error during migration is never evidence that the schema is unchanged.
  if (input.stage === 'migration' || !['unchanged', 'target-schema'].includes(input.databaseState))
    return result('freeze', 'database-state-requires-assessment');

  if (['preflight', 'dependencies'].includes(input.stage)) {
    if (input.databaseState !== 'unchanged') return result('freeze', 'unexpected-database-state');
    return result('preserve-existing', 'stop-before-migration-no-runtime-replacement');
  }

  const { previous, target, compatibility } = input;
  if (
    !validReleasePair(
      previous,
      target,
      input.currentRepository === undefined ? legacyRepository : input.currentRepository,
    )
  )
    return result('freeze', 'invalid-release-pair');

  // These fields are assertions supplied by a trusted evidence collector, not
  // a signature verifier, schema inspector, or proof of current backup health.
  if (
    input.previousVerified !== true ||
    input.targetVerified !== true ||
    input.backupVerified !== true ||
    typeof input.databaseFingerprint !== 'string' ||
    !hash.test(input.databaseFingerprint) ||
    !compatibility ||
    compatibility.result !== 'passed' ||
    (input.currentRepository !== undefined &&
      compatibility.currentRepository !== input.currentRepository) ||
    !isDeepStrictEqual(compatibility.previous, previous) ||
    !isDeepStrictEqual(compatibility.target, target) ||
    compatibility.databaseFingerprint !== input.databaseFingerprint ||
    compatibility.previousRuntimeOnObservedSchema !== true ||
    compatibility.criticalReadWritePassed !== true ||
    compatibility.clientCompatibilityPassed !== true
  )
    return result('freeze', 'missing-or-mismatched-compatibility-evidence');

  if (input.ownerApproved !== true)
    return result('await-owner', 'runtime-only-rollback-review-required');

  // A recommendation only; the eventual operator/runner must recheck all
  // current conditions and preserve database, Redis and media state.
  return result('review-runtime-only-rollback', 'exact-compatible-pair-and-owner-review');
}
