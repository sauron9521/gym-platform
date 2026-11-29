import { readFileSync } from 'node:fs';
import { MODULE_METADATA } from '@nestjs/common/constants';
import type { INestApplication } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../../src/app.module.js';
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
    await app?.close();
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
      AthleteBodyMeasurementsApiModule,
      BodyMeasurementsService,
      BodyMeasurementsController,
    ],
    [
      WorkoutAnalyticsModule,
      AthleteWorkoutAnalyticsApiModule,
      WorkoutAnalyticsService,
      WorkoutAnalyticsController,
    ],
    [WorkoutsModule, AthleteWorkoutsApiModule, WorkoutsService, WorkoutsController],
  ] as const)(
    'composes %s through its Athlete API leaf only',
    (owner, leaf, service, controller) => {
      const rootImports: unknown = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule);
      expect(rootImports).toContain(AthleteApiModule);
      expect(rootImports).not.toContain(owner);
      const audienceImports: unknown = Reflect.getMetadata(
        MODULE_METADATA.IMPORTS,
        AthleteApiModule,
      );
      expect(audienceImports).toContain(leaf);
      const leafImports: unknown = Reflect.getMetadata(MODULE_METADATA.IMPORTS, leaf);
      expect(leafImports).toContain(owner);

      const modules = [...app.get(ModulesContainer).values()];
      expect(
        modules.filter((module) => module.providers.has(service)).map((module) => module.metatype),
      ).toEqual([owner]);
      expect(
        modules
          .filter((module) => module.controllers.has(controller))
          .map((module) => module.metatype),
      ).toEqual([leaf]);
      expect(app.select(owner).get(service, { strict: true })).toBe(app.get(service));
      expect(app.select(leaf).get(controller, { strict: true })).toBe(app.get(controller));
    },
  );

  it('retains exactly five scheduled cron jobs', () => {
    const registry = app.get(SchedulerRegistry);
    expect(registry.getCronJobs().size).toBe(5);
    expect(registry.getIntervals()).toHaveLength(0);
    expect(registry.getTimeouts()).toHaveLength(0);
  });

  it('retains the full canonical OpenAPI contract', () => {
    const canonical: unknown = JSON.parse(
      readFileSync(new URL('../../../openapi/openapi.json', import.meta.url), 'utf8'),
    );
    expect(createOpenApiDocument(app)).toEqual(canonical);
  });
});
