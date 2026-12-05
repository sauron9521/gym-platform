import { relative, sep } from 'node:path';

import { BaseSequencer, type TestSpecification } from 'vitest/node';

// Rounded median Vitest file timings from six successful main CI pairs
// (2026-12-05 UTC, six observations per file; see CI performance guide).
// Keep every measured file explicit; new files receive a conservative estimate.
const measuredTestMs = new Map([
  ['test/e2e/auth/account-recovery-redis.e2e-spec.ts', 100],
  ['test/e2e/auth/account-status-auth.e2e-spec.ts', 2000],
  ['test/e2e/auth/auth-rate-limit.e2e-spec.ts', 100],
  ['test/e2e/auth/auth.e2e-spec.ts', 100],
  ['test/e2e/auth/tokens.controller.e2e-spec.ts', 100],
  ['test/e2e/auth/verification-resend-redis.e2e-spec.ts', 100],
  ['test/e2e/body-measurements/body-measurements.e2e-spec.ts', 2100],
  ['test/e2e/common/csrf-trusted-origin.e2e-spec.ts', 100],
  ['test/e2e/common/error-handling.e2e-spec.ts', 100],
  ['test/e2e/common/exercise-taxonomy-rate-limit.e2e-spec.ts', 200],
  ['test/e2e/common/rate-limit-proxy.e2e-spec.ts', 100],
  ['test/e2e/common/rate-limit-redis-observability.e2e-spec.ts', 100],
  ['test/e2e/common/rate-limit-redis.e2e-spec.ts', 500],
  ['test/e2e/common/workout-set-rate-limit.e2e-spec.ts', 200],
  ['test/e2e/exercises/exercises.e2e-spec.ts', 2400],
  ['test/e2e/infra/app-composition.e2e-spec.ts', 400],
  ['test/e2e/infra/app.e2e-spec.ts', 200],
  ['test/e2e/infra/health.e2e-spec.ts', 300],
  ['test/e2e/infra/http-metrics.e2e-spec.ts', 900],
  ['test/e2e/infra/openapi-contracts.e2e-spec.ts', 1300],
  ['test/e2e/infra/performance-exercise-plans.e2e-spec.ts', 1000],
  ['test/e2e/infra/performance-exercises-repository.e2e-spec.ts', 500],
  ['test/e2e/infra/performance-explain.e2e-spec.ts', 300],
  ['test/e2e/infra/performance-query-count.e2e-spec.ts', 2500],
  ['test/e2e/infra/request-database-timing.e2e-spec.ts', 300],
  ['test/e2e/infra/safe-explain-plan.e2e-spec.ts', 100],
  ['test/e2e/infra/safe-prisma-query-profile.e2e-spec.ts', 100],
  ['test/e2e/notifications/admin-notification-inbox.e2e-spec.ts', 4600],
  ['test/e2e/notifications/notification-inbox.e2e-spec.ts', 4500],
  ['test/e2e/notifications/notification-preferences.e2e-spec.ts', 400],
  ['test/e2e/notifications/notification-settings-api.e2e-spec.ts', 1800],
  ['test/e2e/trainer-athletes/trainer-athlete-exercise-copy.e2e-spec.ts', 3400],
  ['test/e2e/trainer-athletes/trainer-athletes.e2e-spec.ts', 15600],
  ['test/e2e/trainer-onboarding/trainer-applications.e2e-spec.ts', 3400],
  ['test/e2e/trainer-onboarding/trainer-review.e2e-spec.ts', 4000],
  ['test/e2e/training-programs/published-versions.e2e-spec.ts', 2100],
  ['test/e2e/users/account-deletion-mfa.e2e-spec.ts', 3400],
  ['test/e2e/users/account-deletion-redis.e2e-spec.ts', 3600],
  ['test/e2e/users/admin-account-atomic.e2e-spec.ts', 3900],
  ['test/e2e/users/admin-users.e2e-spec.ts', 17100],
  ['test/e2e/users/users.e2e-spec.ts', 3200],
  ['test/e2e/workout-analytics/workout-analytics.e2e-spec.ts', 2300],
  ['test/e2e/workouts/workouts.e2e-spec.ts', 11100],
  ['test/integration/auth/admin-mfa-enrollment.integration.e2e-spec.ts', 21900],
  ['test/integration/auth/auth-account-recovery-throttle.integration.e2e-spec.ts', 1100],
  ['test/integration/auth/auth-account-throttle-redis-resilience.integration.e2e-spec.ts', 1400],
  ['test/integration/auth/auth-cleanup-batches.integration.e2e-spec.ts', 400],
  ['test/integration/auth/auth-cleanup-volume.integration.e2e-spec.ts', 1000],
  ['test/integration/auth/auth-deleted-account.integration.e2e-spec.ts', 1500],
  ['test/integration/auth/auth-email-verification.integration.e2e-spec.ts', 4200],
  ['test/integration/auth/auth-no-store.integration.e2e-spec.ts', 200],
  ['test/integration/auth/auth-password-reset.integration.e2e-spec.ts', 6900],
  ['test/integration/auth/auth-recovery-rate-limit.integration.e2e-spec.ts', 1400],
  ['test/integration/auth/auth-registration-email-delivery.integration.e2e-spec.ts', 900],
  ['test/integration/auth/auth-session-management.integration.e2e-spec.ts', 13600],
  ['test/integration/auth/auth-session.integration.e2e-spec.ts', 1000],
  ['test/integration/auth/auth-token-flow.integration.e2e-spec.ts', 7800],
  ['test/integration/auth/auth-verification-resend-user-throttle.integration.e2e-spec.ts', 2800],
  ['test/integration/auth/auth.integration.e2e-spec.ts', 1300],
  ['test/integration/auth/authentication-mfa-store.contract.e2e-spec.ts', 1400],
  ['test/integration/auth/authentication-session-store.contract.e2e-spec.ts', 1100],
  ['test/integration/auth/authentication-token-store.contract.e2e-spec.ts', 1200],
  ['test/integration/auth/persisted-admin-mfa-challenge.integration.e2e-spec.ts', 4700],
  ['test/integration/auth/persisted-admin-session-authority.integration.e2e-spec.ts', 1000],
  ['test/integration/auth/prisma-session.store.integration.e2e-spec.ts', 400],
  ['test/integration/auth/prisma-token.store.integration.e2e-spec.ts', 700],
  ['test/integration/common/api-principal-isolation.integration.e2e-spec.ts', 2000],
  ['test/integration/common/private-api-response-headers.integration.e2e-spec.ts', 300],
  ['test/integration/exercises/exercise-create-revocation.integration.e2e-spec.ts', 400],
  ['test/integration/exercises/exercise-management-revocation.integration.e2e-spec.ts', 300],
  ['test/integration/exercises/exercise-program-library.integration.e2e-spec.ts', 500],
  ['test/integration/exercises/exercise-trainer-access.integration.e2e-spec.ts', 2900],
  ['test/integration/infra/database-pool.integration.e2e-spec.ts', 3900],
  ['test/integration/infra/list-query-indexes.integration.e2e-spec.ts', 100],
  ['test/integration/notifications/notification-delivery.integration.e2e-spec.ts', 700],
  ['test/integration/notifications/notification-email.integration.e2e-spec.ts', 700],
  ['test/integration/notifications/notification-queue-metrics.integration.e2e-spec.ts', 400],
  ['test/integration/notifications/notification-retention.integration.e2e-spec.ts', 1100],
  ['test/integration/notifications/outbox-dispatch.integration.e2e-spec.ts', 400],
  ['test/integration/notifications/outbox-publisher.integration.e2e-spec.ts', 200],
  ['test/integration/notifications/program-notifications.integration.e2e-spec.ts', 2200],
  ['test/integration/notifications/trainer-notifications.integration.e2e-spec.ts', 3200],
  ['test/integration/notifications/trainer-review-notifications.integration.e2e-spec.ts', 1800],
  [
    'test/integration/trainer-athletes/trainer-athlete-read-capability.integration.e2e-spec.ts',
    900,
  ],
  ['test/integration/trainer-onboarding/trainer-onboarding-schema.integration.e2e-spec.ts', 300],
  [
    'test/integration/training-programs/training-program-assignment-state.integration.e2e-spec.ts',
    1200,
  ],
  [
    'test/integration/training-programs/training-program-assignment.repository.integration.e2e-spec.ts',
    800,
  ],
  [
    'test/integration/training-programs/training-program-crud-capability.integration.e2e-spec.ts',
    900,
  ],
  [
    'test/integration/training-programs/training-program-exercise-capability.integration.e2e-spec.ts',
    500,
  ],
  [
    'test/integration/training-programs/training-program-publication-integrity.integration.e2e-spec.ts',
    800,
  ],
  [
    'test/integration/training-programs/training-program-set-capability.integration.e2e-spec.ts',
    400,
  ],
  [
    'test/integration/training-programs/training-program-version.repository.integration.e2e-spec.ts',
    700,
  ],
  [
    'test/integration/training-programs/training-program-workout-capability.integration.e2e-spec.ts',
    500,
  ],
  ['test/integration/users/admin-membership-bootstrap.integration.e2e-spec.ts', 300],
  ['test/integration/users/admin-membership-reader.integration.e2e-spec.ts', 700],
  ['test/integration/users/admin-membership-reconciliation.integration.e2e-spec.ts', 300],
  ['test/integration/users/admin-membership.integration.e2e-spec.ts', 500],
  ['test/integration/users/users.repository.integration.e2e-spec.ts', 300],
  ['test/integration/workouts/workout-creation-capability-revocation.integration.e2e-spec.ts', 400],
  [
    'test/integration/workouts/workout-management-capability-revocation.integration.e2e-spec.ts',
    600,
  ],
  ['test/integration/workouts/workout-set-capability-revocation.integration.e2e-spec.ts', 400],
  ['test/integration/workouts/workouts.repository.integration.e2e-spec.ts', 2100],
]);

const defaultTestMs = 2000;
const fileOverheadMs = 600;
// Rounded shard-1-only preflight/restore overhead plus common setup skew.
export const firstShardOverheadMs = 25_000;

export function estimateApiE2eFileMs(path: string): number {
  return (measuredTestMs.get(path) ?? defaultTestMs) + fileOverheadMs;
}

export class ApiE2eSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { root, shard } = this.ctx.config;
    if (shard?.count !== 2 || files.length < 2) return super.shard(files);

    const [heaviest, next, ...remainder] = files
      .map((spec) => {
        const path = relative(root, spec.moduleId).split(sep).join('/');
        const cost = estimateApiE2eFileMs(path);
        return { spec, path, cost };
      })
      .sort((a, b) => b.cost - a.cost || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

    // Seed both shards even when a filtered run selects only a few files.
    const first = { specs: [next.spec], load: next.cost + firstShardOverheadMs };
    const second = { specs: [heaviest.spec], load: heaviest.cost };
    for (const { spec, cost } of remainder) {
      const target = first.load <= second.load ? first : second;
      target.specs.push(spec);
      target.load += cost;
    }

    return shard.index === 1 ? first.specs : second.specs;
  }
}
