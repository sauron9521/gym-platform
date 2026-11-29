import { readFileSync } from 'node:fs';
import { MODULE_METADATA } from '@nestjs/common/constants';
import type { INestApplication } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
import { AuthenticationRegistry, AuthenticationStorage } from '@nestjs/authentication';
import {
  EmailVerificationMailer,
  PasswordResetMailer,
} from '../../../src/modules/auth/mailers/index.js';
import { JwtAuth, SessionAuth } from '../../../src/modules/auth/providers/index.js';
import { AdminSessionAuth } from '../../../src/modules/auth/providers/admin-session-auth.provider.js';
import { AdminMfaSessionReader } from '../../../src/modules/auth/stores/admin-mfa-session-reader.js';
import { AdminMfaChallengeService } from '../../../src/modules/auth/services/admin-mfa-challenge.service.js';
import { AdminMfaReplacementService } from '../../../src/modules/auth/services/admin-mfa-replacement.service.js';
import { AdminMfaRecoveryService } from '../../../src/modules/auth/services/admin-mfa-recovery.service.js';
import { AdminMfaEnrollmentService } from '../../../src/modules/auth/services/admin-mfa-enrollment.service.js';
import { AdminCookieAuthService } from '../../../src/modules/auth/services/admin-cookie-auth.service.js';
import { AdminSessionFacade } from '../../../src/modules/auth/services/admin-session.facade.js';
import { AdminSignInService } from '../../../src/modules/auth/services/admin-sign-in.service.js';
import { AuthHttpQuotaFacade } from '../../../src/modules/auth/services/auth-http-quota.facade.js';
import {
  CredentialsService,
  TokenCleanupService,
} from '../../../src/modules/auth/services/index.js';
import { AuthAccountThrottleService } from '../../../src/modules/auth/services/auth-account-throttle.service.js';
import { AuthCleanupLockService } from '../../../src/modules/auth/services/auth-cleanup-lock.service.js';
import {
  PrismaMfaStore,
  PrismaSessionStore,
  PrismaTokenStore,
} from '../../../src/modules/auth/stores/index.js';
import { UsersRepository } from '../../../src/modules/users/repositories/users.repository.js';
import { AdminUsersReadService } from '../../../src/modules/users/services/admin-users-read.service.js';
import { UsersService } from '../../../src/modules/users/services/users.service.js';
import { UsersAuthFacade } from '../../../src/modules/users/services/users-auth.facade.js';
import { AdminAccountStatusService } from '../../../src/modules/users/services/admin-account-status.service.js';
import { AvatarDiskStorage } from '../../../src/modules/users/avatar/avatar-disk.storage.js';
import { AvatarService } from '../../../src/modules/users/avatar/avatar.service.js';
import { AvatarSelfFacade } from '../../../src/modules/users/avatar/avatar-self.facade.js';
import { AvatarImageProcessor } from '../../../src/modules/users/avatar/avatar-image.processor.js';
import { AvatarOrphanCleanupService } from '../../../src/modules/users/avatar/avatar-orphan-cleanup.service.js';
import { AvatarPublicReadFacade } from '../../../src/modules/users/avatar/avatar-public-read.facade.js';
import { PublicAuthApiModule } from '../../../src/api/public/auth/public-auth-api.module.js';
import { AuthController } from '../../../src/api/public/auth/controllers/auth.controller.js';
import { EmailVerificationController } from '../../../src/api/public/auth/controllers/email-verification.controller.js';
import { PasswordResetController } from '../../../src/api/public/auth/controllers/password-reset.controller.js';
import { SignOutController } from '../../../src/api/public/auth/controllers/sign-out.controller.js';
import { TokensController } from '../../../src/api/public/auth/controllers/tokens.controller.js';
import { SharedAuthApiModule } from '../../../src/api/shared/auth/shared-auth-api.module.js';
import { EmailVerificationResendController } from '../../../src/api/shared/auth/controllers/email-verification-resend.controller.js';
import { SessionsController } from '../../../src/api/shared/auth/controllers/sessions.controller.js';
import { AdminAuthApiModule } from '../../../src/api/admin/auth/admin-auth-api.module.js';
import { AdminAuthController } from '../../../src/api/admin/auth/controllers/admin-auth.controller.js';
import { AdminSessionsController } from '../../../src/api/admin/auth/controllers/admin-sessions.controller.js';
import { PublicUsersApiModule } from '../../../src/api/public/users/public-users-api.module.js';
import { AvatarPublicController } from '../../../src/api/public/users/controllers/avatar-public.controller.js';
import { SharedUsersApiModule } from '../../../src/api/shared/users/shared-users-api.module.js';
import { UsersController } from '../../../src/api/shared/users/controllers/users.controller.js';
import { AdminUsersApiModule } from '../../../src/api/admin/users/admin-users-api.module.js';
import { AdminUsersController } from '../../../src/api/admin/users/controllers/admin-users.controller.js';
import { RolesGuard } from '../../../src/common/guards/roles.guard.js';
import { PermissionsGuard } from '../../../src/common/rbac/permissions.guard.js';
import { AdminNotificationsApiModule } from '../../../src/api/admin/notifications/admin-notifications-api.module.js';
import { SharedNotificationsApiModule } from '../../../src/api/shared/notifications/shared-notifications-api.module.js';
import { AdminNotificationInboxController } from '../../../src/api/admin/notifications/controllers/admin-notification-inbox.controller.js';
import { NotificationSettingsController } from '../../../src/api/shared/notifications/controllers/notification-settings.controller.js';
import { NotificationInboxController } from '../../../src/api/shared/notifications/controllers/notification-inbox.controller.js';
import { NotificationSettingsRepository } from '../../../src/modules/notifications/repositories/notification-settings.repository.js';
import { NotificationInboxRepository } from '../../../src/modules/notifications/repositories/notification-inbox.repository.js';
import { OutboxDispatchRepository } from '../../../src/modules/notifications/repositories/outbox-dispatch.repository.js';
import { OutboxDispatchService } from '../../../src/modules/notifications/services/outbox-dispatch.service.js';
import { NotificationDeliveryRepository } from '../../../src/modules/notifications/repositories/notification-delivery.repository.js';
import { NotificationRetentionRepository } from '../../../src/modules/notifications/repositories/notification-retention.repository.js';
import { NotificationRetentionService } from '../../../src/modules/notifications/services/notification-retention.service.js';
import { NotificationEmailSender } from '../../../src/modules/notifications/delivery/notification-email.sender.js';
import { NotificationEmailDispatchService } from '../../../src/modules/notifications/services/notification-email-dispatch.service.js';
import { AdminNotificationInboxRepository } from '../../../src/modules/notifications/repositories/admin-notification-inbox.repository.js';
import {
  NotificationSettingsService,
  NotificationInboxService,
  AdminNotificationInboxService,
} from '../../../src/modules/notifications/public-api.js';
import { NotificationWorkerMetricsModule } from '../../../src/common/http-metrics/notification-worker-metrics.module.js';
import { NotificationWorkerMetricsRegistry } from '../../../src/common/http-metrics/notification-worker-metrics.registry.js';
import { NotificationQueueMetricsService } from '../../../src/common/http-metrics/notification-queue-metrics.service.js';
import { AdminTrainerOnboardingApiModule } from '../../../src/api/admin/trainer-onboarding/admin-trainer-onboarding-api.module.js';
import { SharedTrainerOnboardingApiModule } from '../../../src/api/shared/trainer-onboarding/shared-trainer-onboarding-api.module.js';
import { SharedAccountDeletionRequestsApiModule } from '../../../src/api/shared/account-deletion-requests/shared-account-deletion-requests-api.module.js';
import { TrainerReviewController } from '../../../src/api/admin/trainer-onboarding/controllers/trainer-review.controller.js';
import { TrainerApplicationsController } from '../../../src/api/shared/trainer-onboarding/controllers/trainer-applications.controller.js';
import { AccountDeletionRequestsController } from '../../../src/api/shared/account-deletion-requests/controllers/account-deletion-requests.controller.js';
import { AccountDeletionRequestsRepository } from '../../../src/modules/account-deletion-requests/repositories/account-deletion-requests.repository.js';
import { TrainerApplicationsRepository } from '../../../src/modules/trainer-onboarding/repositories/trainer-applications.repository.js';
import { TrainerReviewRepository } from '../../../src/modules/trainer-onboarding/repositories/trainer-review.repository.js';
import { AdminAuditModule } from '../../../src/common/audit/admin-audit.module.js';
import { AdminAuditLogger } from '../../../src/common/audit/admin-audit.logger.js';
import { RateLimitStorageModule } from '../../../src/common/rate-limit/rate-limit-storage.module.js';
import { DistributedThrottlerStorage } from '../../../src/common/rate-limit/distributed-throttler.storage.js';
import { AdminApiModule } from '../../../src/api/admin/admin-api.module.js';
import {
  TrainerApplicationsService,
  TrainerReviewService,
} from '../../../src/modules/trainer-onboarding/public-api.js';
import { AccountDeletionRequestsService } from '../../../src/modules/account-deletion-requests/public-api.js';
import { TrainerApiModule } from '../../../src/api/trainer/trainer-api.module.js';
import { PublicApiModule } from '../../../src/api/public/public-api.module.js';
import { SharedApiModule } from '../../../src/api/shared/shared-api.module.js';
import { AthleteExercisesApiModule } from '../../../src/api/athlete/exercises/athlete-exercises-api.module.js';
import { AthleteTrainingProgramsApiModule } from '../../../src/api/athlete/training-programs/athlete-training-programs-api.module.js';
import { PublicExercisesApiModule } from '../../../src/api/public/exercises/public-exercises-api.module.js';
import { SharedExercisesApiModule } from '../../../src/api/shared/exercises/shared-exercises-api.module.js';
import { SharedTrainerAthletesApiModule } from '../../../src/api/shared/trainer-athletes/shared-trainer-athletes-api.module.js';
import { SharedTrainingProgramsApiModule } from '../../../src/api/shared/training-programs/shared-training-programs-api.module.js';
import { TrainerTrainerAthletesApiModule } from '../../../src/api/trainer/trainer-athletes/trainer-trainer-athletes-api.module.js';
import { TrainerTrainingProgramsApiModule } from '../../../src/api/trainer/training-programs/trainer-training-programs-api.module.js';
import { ExerciseTrainerAccessController } from '../../../src/api/athlete/exercises/controllers/exercise-trainer-access.controller.js';
import { PublicExercisesController } from '../../../src/api/public/exercises/controllers/public-exercises.controller.js';
import { ExercisesController } from '../../../src/api/shared/exercises/controllers/exercises.controller.js';
import { TrainerAthletesController } from '../../../src/api/shared/trainer-athletes/controllers/trainer-athletes.controller.js';
import { TrainerDashboardController } from '../../../src/api/trainer/trainer-athletes/controllers/trainer-dashboard.controller.js';
import { AthleteTrainingProgramAssignmentsController } from '../../../src/api/athlete/training-programs/controllers/athlete-training-program-assignments.controller.js';
import { SharedTrainingProgramAssignmentsController } from '../../../src/api/shared/training-programs/controllers/shared-training-program-assignments.controller.js';
import { TrainerTrainingProgramAssignmentsController } from '../../../src/api/trainer/training-programs/controllers/training-program-assignments.controller.js';
import { TrainingProgramExercisesController } from '../../../src/api/trainer/training-programs/controllers/training-program-exercises.controller.js';
import { TrainingProgramSetsController } from '../../../src/api/trainer/training-programs/controllers/training-program-sets.controller.js';
import { TrainingProgramVersionsController } from '../../../src/api/trainer/training-programs/controllers/training-program-versions.controller.js';
import { TrainingProgramWorkoutsController } from '../../../src/api/trainer/training-programs/controllers/training-program-workouts.controller.js';
import { TrainingProgramsController } from '../../../src/api/trainer/training-programs/controllers/training-programs.controller.js';
import {
  ExercisesService,
  ExerciseTrainerAccessService,
} from '../../../src/modules/exercises/public-api.js';
import {
  TrainerAthletesService,
  TrainerDashboardService,
} from '../../../src/modules/trainer-athletes/public-api.js';
import { TrainingProgramsService } from '../../../src/modules/training-programs/public-api.js';
import { AthleteApiModule } from '../../../src/api/athlete/athlete-api.module.js';
import { AthleteBodyMeasurementsApiModule } from '../../../src/api/athlete/body-measurements/athlete-body-measurements-api.module.js';
import { AthleteWorkoutAnalyticsApiModule } from '../../../src/api/athlete/workout-analytics/athlete-workout-analytics-api.module.js';
import { AthleteWorkoutsApiModule } from '../../../src/api/athlete/workouts/athlete-workouts-api.module.js';
import { BodyMeasurementsController } from '../../../src/api/athlete/body-measurements/controllers/body-measurements.controller.js';
import { WorkoutAnalyticsController } from '../../../src/api/athlete/workout-analytics/controllers/workout-analytics.controller.js';
import { WorkoutsController } from '../../../src/api/athlete/workouts/controllers/workouts.controller.js';
import { createOpenApiDocument } from '../../../src/infra/openapi/openapi.js';
import { AccountDeletionRequestsModule } from '../../../src/modules/account-deletion-requests/account-deletion-requests.module.js';
import { AuthModule } from '../../../src/modules/auth/auth.module.js';
import { BodyMeasurementsModule } from '../../../src/modules/body-measurements/body-measurements.module.js';
import { BodyMeasurementsService } from '../../../src/modules/body-measurements/public-api.js';
import { ExercisesModule } from '../../../src/modules/exercises/exercises.module.js';
import { NotificationsModule } from '../../../src/modules/notifications/notifications.module.js';
import { TrainerAthletesModule } from '../../../src/modules/trainer-athletes/trainer-athletes.module.js';
import { TrainerOnboardingModule } from '../../../src/modules/trainer-onboarding/trainer-onboarding.module.js';
import { TrainingProgramsModule } from '../../../src/modules/training-programs/training-programs.module.js';
import { UsersModule } from '../../../src/modules/users/users.module.js';
import { WorkoutAnalyticsModule } from '../../../src/modules/workout-analytics/workout-analytics.module.js';
import { WorkoutAnalyticsService } from '../../../src/modules/workout-analytics/public-api.js';
import { WorkoutsModule } from '../../../src/modules/workouts/workouts.module.js';
import { WorkoutsService } from '../../../src/modules/workouts/public-api.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Production AppModule composition (HTTP + PostgreSQL)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    useTestDatabase();
    // No test-only feature imports: they could hide a missing production edge.
    const fixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = fixture.createNestApplication();
    await app.init();
  }, 30_000);

  afterAll(async () => {
    if (!app) return;
    const registry = app.get(SchedulerRegistry);
    const shutdown = [
      OutboxDispatchService,
      NotificationEmailDispatchService,
      NotificationRetentionService,
    ].map((worker) => vi.spyOn(app.get(worker), 'onModuleDestroy'));
    try {
      await app.close();
      for (const hook of shutdown) expect(hook).toHaveBeenCalledTimes(1);
      expect(registry.getCronJobs().size).toBe(0);
    } finally {
      for (const hook of shutdown) hook.mockRestore();
    }
  }, 20_000);

  it('reaches every business module exactly once without business controllers', () => {
    const modules = [...app.get(ModulesContainer).values()];
    for (const owner of [
      AccountDeletionRequestsModule,
      AuthModule,
      BodyMeasurementsModule,
      ExercisesModule,
      NotificationsModule,
      TrainerAthletesModule,
      TrainerOnboardingModule,
      TrainingProgramsModule,
      UsersModule,
      WorkoutAnalyticsModule,
      WorkoutsModule,
    ]) {
      const instances = modules.filter((module) => module.metatype === owner);
      expect(instances, owner.name).toHaveLength(1);
      expect(instances[0]?.controllers.size, owner.name).toBe(0);
    }
  });

  it.each([
    [
      BodyMeasurementsModule,
      AthleteApiModule,
      AthleteBodyMeasurementsApiModule,
      BodyMeasurementsService,
      [BodyMeasurementsController],
    ],
    [
      WorkoutAnalyticsModule,
      AthleteApiModule,
      AthleteWorkoutAnalyticsApiModule,
      WorkoutAnalyticsService,
      [WorkoutAnalyticsController],
    ],
    [
      WorkoutsModule,
      AthleteApiModule,
      AthleteWorkoutsApiModule,
      WorkoutsService,
      [WorkoutsController],
    ],
    [
      ExercisesModule,
      PublicApiModule,
      PublicExercisesApiModule,
      ExercisesService,
      [PublicExercisesController],
    ],
    [
      ExercisesModule,
      SharedApiModule,
      SharedExercisesApiModule,
      ExercisesService,
      [ExercisesController],
    ],
    [
      ExercisesModule,
      AthleteApiModule,
      AthleteExercisesApiModule,
      ExerciseTrainerAccessService,
      [ExerciseTrainerAccessController],
    ],
    [
      TrainerAthletesModule,
      SharedApiModule,
      SharedTrainerAthletesApiModule,
      TrainerAthletesService,
      [TrainerAthletesController],
    ],
    [
      TrainerAthletesModule,
      TrainerApiModule,
      TrainerTrainerAthletesApiModule,
      TrainerDashboardService,
      [TrainerDashboardController],
    ],
    [
      TrainingProgramsModule,
      SharedApiModule,
      SharedTrainingProgramsApiModule,
      TrainingProgramsService,
      [SharedTrainingProgramAssignmentsController],
    ],
    [
      TrainingProgramsModule,
      AthleteApiModule,
      AthleteTrainingProgramsApiModule,
      TrainingProgramsService,
      [AthleteTrainingProgramAssignmentsController],
    ],
    [
      TrainingProgramsModule,
      TrainerApiModule,
      TrainerTrainingProgramsApiModule,
      TrainingProgramsService,
      [
        TrainerTrainingProgramAssignmentsController,
        TrainingProgramExercisesController,
        TrainingProgramSetsController,
        TrainingProgramVersionsController,
        TrainingProgramWorkoutsController,
        TrainingProgramsController,
      ],
    ],
    [
      TrainerOnboardingModule,
      SharedApiModule,
      SharedTrainerOnboardingApiModule,
      TrainerApplicationsService,
      [TrainerApplicationsController],
    ],
    [
      TrainerOnboardingModule,
      AdminApiModule,
      AdminTrainerOnboardingApiModule,
      TrainerReviewService,
      [TrainerReviewController],
    ],
    [
      AccountDeletionRequestsModule,
      SharedApiModule,
      SharedAccountDeletionRequestsApiModule,
      AccountDeletionRequestsService,
      [AccountDeletionRequestsController],
    ],
    [
      NotificationsModule,
      SharedApiModule,
      SharedNotificationsApiModule,
      NotificationSettingsService,
      [NotificationSettingsController],
    ],
    [
      NotificationsModule,
      SharedApiModule,
      SharedNotificationsApiModule,
      NotificationInboxService,
      [NotificationInboxController],
    ],
    [
      NotificationsModule,
      AdminApiModule,
      AdminNotificationsApiModule,
      AdminNotificationInboxService,
      [AdminNotificationInboxController],
    ],
    [
      AuthModule,
      PublicApiModule,
      PublicAuthApiModule,
      CredentialsService,
      [
        AuthController,
        TokensController,
        PasswordResetController,
        EmailVerificationController,
        SignOutController,
      ],
    ],
    [
      AuthModule,
      SharedApiModule,
      SharedAuthApiModule,
      AuthHttpQuotaFacade,
      [EmailVerificationResendController, SessionsController],
    ],
    [AuthModule, AdminApiModule, AdminAuthApiModule, AdminSignInService, [AdminAuthController]],
    [AuthModule, AdminApiModule, AdminAuthApiModule, AdminSessionFacade, [AdminSessionsController]],
    [
      UsersModule,
      PublicApiModule,
      PublicUsersApiModule,
      AvatarPublicReadFacade,
      [AvatarPublicController],
    ],
    [UsersModule, SharedApiModule, SharedUsersApiModule, UsersService, [UsersController]],
    [UsersModule, SharedApiModule, SharedUsersApiModule, AvatarSelfFacade, [UsersController]],
    [
      UsersModule,
      AdminApiModule,
      AdminUsersApiModule,
      AdminUsersReadService,
      [AdminUsersController],
    ],
  ] as const)(
    'composes %s through %s / %s without a direct root import',
    (owner, audience, leaf, service, controllers) => {
      const rootImports: unknown = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule);
      expect(rootImports).toContain(audience);
      expect(rootImports).not.toContain(owner);
      const audienceImports: unknown = Reflect.getMetadata(MODULE_METADATA.IMPORTS, audience);
      expect(audienceImports).toContain(leaf);
      const leafImports: unknown = Reflect.getMetadata(MODULE_METADATA.IMPORTS, leaf);
      expect(leafImports).toContain(owner);

      const modules = [...app.get(ModulesContainer).values()];
      expect(modules.filter((module) => module.metatype === leaf)).toHaveLength(1);
      expect(
        modules.filter((module) => module.providers.has(service)).map((module) => module.metatype),
      ).toEqual([owner]);
      expect(app.select(owner).get(service, { strict: true })).toBe(app.get(service));
      for (const controller of controllers) {
        expect(
          modules
            .filter((module) => module.controllers.has(controller))
            .map((module) => module.metatype),
        ).toEqual([leaf]);
        expect(app.select(leaf).get(controller, { strict: true })).toBe(app.get(controller));
      }
    },
  );

  it.each([
    [TrainerOnboardingModule, TrainerApplicationsRepository],
    [TrainerOnboardingModule, TrainerReviewRepository],
    [AccountDeletionRequestsModule, AccountDeletionRequestsRepository],
    [AdminAuditModule, AdminAuditLogger],
    [RateLimitStorageModule, DistributedThrottlerStorage],
    [NotificationsModule, NotificationSettingsRepository],
    [NotificationsModule, NotificationInboxRepository],
    [NotificationsModule, AdminNotificationInboxRepository],
    [NotificationsModule, OutboxDispatchRepository],
    [NotificationsModule, OutboxDispatchService],
    [NotificationsModule, NotificationDeliveryRepository],
    [NotificationsModule, NotificationRetentionRepository],
    [NotificationsModule, NotificationRetentionService],
    [NotificationsModule, NotificationEmailSender],
    [NotificationsModule, NotificationEmailDispatchService],
    [NotificationWorkerMetricsModule, NotificationWorkerMetricsRegistry],
    [AppModule, NotificationQueueMetricsService],
    [AuthModule, AuthAccountThrottleService],
    [AuthModule, SessionAuth],
    [AuthModule, AdminCookieAuthService],
    [AuthModule, AdminMfaEnrollmentService],
    [AuthModule, AdminMfaChallengeService],
    [AuthModule, AdminMfaRecoveryService],
    [AuthModule, AdminMfaReplacementService],
    [AuthModule, AdminMfaSessionReader],
    [AuthModule, AdminSessionAuth],
    [AuthModule, EmailVerificationMailer],
    [AuthModule, JwtAuth],
    [AuthModule, PasswordResetMailer],
    [AuthModule, PrismaMfaStore],
    [AuthModule, PrismaSessionStore],
    [AuthModule, PrismaTokenStore],
    [AuthModule, TokenCleanupService],
    [AuthModule, AuthCleanupLockService],
    [UsersModule, UsersRepository],
    [UsersModule, UsersAuthFacade],
    [UsersModule, AdminAccountStatusService],
    [UsersModule, AvatarService],
    [UsersModule, AvatarDiskStorage],
    [UsersModule, AvatarImageProcessor],
    [UsersModule, AvatarOrphanCleanupService],
  ] as const)('retains unique %s / %s provider ownership', (owner, provider) => {
    const modules = [...app.get(ModulesContainer).values()];
    expect(
      modules.filter((module) => module.providers.has(provider)).map((module) => module.metatype),
    ).toEqual([owner]);
    expect(app.select(owner).get(provider, { strict: true })).toBe(app.get(provider));
  });

  it('has no direct business-module imports at the root', () => {
    const rootImports: unknown = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule);
    for (const owner of [
      AccountDeletionRequestsModule,
      AuthModule,
      BodyMeasurementsModule,
      ExercisesModule,
      NotificationsModule,
      TrainerAthletesModule,
      TrainerOnboardingModule,
      TrainingProgramsModule,
      UsersModule,
      WorkoutAnalyticsModule,
      WorkoutsModule,
    ]) {
      expect(rootImports).not.toContain(owner);
    }
    expect(rootImports).toEqual(
      expect.arrayContaining([
        PublicApiModule,
        SharedApiModule,
        AthleteApiModule,
        TrainerApiModule,
        AdminApiModule,
      ]),
    );
  });

  it('registers the existing ordered authentication providers, handlers and database stores exactly once', () => {
    const modules = [...app.get(ModulesContainer).values()];
    const auth = app.select(AuthModule);
    const registry = app.get(AuthenticationRegistry);
    const storage = app.get(AuthenticationStorage);
    const chain = [SessionAuth, JwtAuth, AdminSessionAuth] as const;
    expect(registry.providers).toHaveLength(chain.length);
    for (const [index, provider] of chain.entries()) {
      expect(registry.providers[index]).toBe(auth.get(provider, { strict: true }));
    }
    expect(registry.handler('emailVerification')).toBe(
      auth.get(EmailVerificationMailer, { strict: true }),
    );
    expect(registry.handler('passwordReset')).toBe(auth.get(PasswordResetMailer, { strict: true }));
    expect(storage.sessions).toBe(auth.get(PrismaSessionStore, { strict: true }));
    expect(storage.refreshTokens).toBe(auth.get(PrismaTokenStore, { strict: true }));
    expect(storage.emailTokens).toBe(auth.get(PrismaTokenStore, { strict: true }));
    expect(storage.mfa).toBe(auth.get(PrismaMfaStore, { strict: true }));
    for (const provider of [AuthenticationRegistry, AuthenticationStorage]) {
      expect(modules.filter((module) => module.providers.has(provider))).toHaveLength(1);
    }
    expect(app.select(AppModule).get(RolesGuard, { strict: true })).toBe(app.get(RolesGuard));
    expect(app.select(AppModule).get(PermissionsGuard, { strict: true })).toBe(
      app.get(PermissionsGuard),
    );
  });

  it('exposes the same worker counters through the root queue metrics service', async () => {
    const workers = app
      .select(NotificationWorkerMetricsModule)
      .get(NotificationWorkerMetricsRegistry, { strict: true });
    const queue = app.select(AppModule).get(NotificationQueueMetricsService, { strict: true });
    const metric = 'gym_api_notification_outbox_results_total{outcome="processed"}';
    const read = (text: string) => {
      const line = text.split('\n').find((row) => row.startsWith(metric + ' '));
      expect(line).toBeDefined();
      return Number(line!.slice(metric.length + 1));
    };
    const before = read(workers.render());
    workers.recordOutbox({ processed: 1 });
    expect(read(await queue.render())).toBe(before + 1);
  });

  it('retains exactly five scheduled cron jobs with the existing schedules', () => {
    const registry = app.get(SchedulerRegistry);
    const jobs = [...registry.getCronJobs().values()];
    expect(jobs.map((job) => String(job.cronTime.source)).sort()).toEqual(
      [
        CronExpression.EVERY_DAY_AT_3AM,
        '0 4 * * *',
        '*/15 * * * * *',
        '*/15 * * * * *',
        '0 */15 * * * *',
      ].sort(),
    );
    expect(jobs.every((job) => job.waitForCompletion)).toBe(true);
    expect(jobs.filter((job) => job.cronTime.timeZone === 'Europe/Kyiv')).toHaveLength(2);
    expect(registry.getIntervals()).toHaveLength(0);
    expect(registry.getTimeouts()).toHaveLength(0);
  });

  it('registers every canonical method/path exactly once, with only the excluded metrics route extra', () => {
    // This acceptance check is specific to the current Express adapter. Do not
    // silently skip it if the adapter changes; re-evaluate during that migration.
    const express = app.getHttpAdapter().getInstance() as {
      router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
    };
    const methods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
    // Nest binds the three root middleware to Express all-method wildcard
    // routes. These are not controller endpoints.
    const middleware = express.router.stack.filter(({ route }) => route?.path === '/{*splat}');
    expect(middleware).toHaveLength(3);
    const actual = express.router.stack.flatMap(({ route }) => {
      if (!route || route.path === '/{*splat}') return [];
      const path = route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
      return Object.entries(route.methods)
        .filter(([, enabled]) => enabled)
        .map(([method]) => method + ' ' + path);
    });
    const expected = Object.entries(createOpenApiDocument(app).paths).flatMap(([path, item]) =>
      Object.keys(item)
        .filter((method) => methods.has(method))
        .map((method) => method + ' ' + path),
    );
    // Compare arrays, not sets: duplicates must fail, even if Swagger collapses them.
    expect(actual.sort()).toEqual([...expected, 'get /internal/metrics'].sort());
  });

  it('retains the full canonical OpenAPI contract', () => {
    const canonical: unknown = JSON.parse(
      readFileSync(new URL('../../../openapi/openapi.json', import.meta.url), 'utf8'),
    );
    expect(createOpenApiDocument(app)).toEqual(canonical);
  });
});
