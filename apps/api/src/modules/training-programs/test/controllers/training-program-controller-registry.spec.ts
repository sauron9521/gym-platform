import { createHash } from 'node:crypto';

import { RequestMethod, type ExecutionContext } from '@nestjs/common';
import type { ThrottlerGenerateKeyFunction } from '@nestjs/throttler';
import { METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';

import { TrainingProgramAssignmentsController } from '../../controllers/training-program-assignments.controller.js';
import { TrainingProgramVersionsController } from '../../controllers/training-program-versions.controller.js';
import { TrainingProgramWorkoutsController } from '../../controllers/training-program-workouts.controller.js';
import { TrainingProgramExercisesController } from '../../controllers/training-program-exercises.controller.js';
import { TrainingProgramSetsController } from '../../controllers/training-program-sets.controller.js';
import { TrainingProgramsController } from '../../controllers/training-programs.controller.js';
import { TrainingProgramsModule } from '../../training-programs.module.js';

describe('TrainingProgramsModule controller registry', () => {
  const expectedControllers = [
    TrainingProgramAssignmentsController,
    TrainingProgramVersionsController,
    TrainingProgramWorkoutsController,
    TrainingProgramExercisesController,
    TrainingProgramSetsController,
    TrainingProgramsController,
  ];

  it('preserves the complete controller registration order', () => {
    const controllers: unknown[] = Reflect.getMetadata(
      MODULE_METADATA.CONTROLLERS,
      TrainingProgramsModule,
    );
    expect(controllers).toEqual(expectedControllers);
  });

  const routes = () =>
    expectedControllers.flatMap((controller) => {
      const base = Reflect.getMetadata(PATH_METADATA, controller) as string;
      return Object.getOwnPropertyNames(controller.prototype)
        .filter((name) => name !== 'constructor')
        .map((name) => {
          const handler = Object.getOwnPropertyDescriptor(controller.prototype, name)?.value as (
            ...args: unknown[]
          ) => unknown;
          const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
          const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
          expect(method, `Missing HTTP method for ${controller.name}.${name}`).toBeDefined();
          expect(path, `Missing HTTP path for ${controller.name}.${name}`).toBeDefined();
          return { controller, name, handler, method, path: path ? `${base}/${path}` : base };
        });
    });
  it('exposes exactly 26 unique HTTP method/path pairs', () => {
    const keys = routes().map(({ method, path }) => `${method}:${path}`);
    expect(keys).toHaveLength(26);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each([
    [RequestMethod.GET, 'assignments', ':programId'],
    [
      RequestMethod.PATCH,
      ':programId/versions/:versionId/workouts/:workoutId/exercises/reorder',
      ':programId/versions/:versionId/workouts/:workoutId/exercises/:exerciseId',
    ],
    [
      RequestMethod.PATCH,
      ':programId/versions/:versionId/workouts/:workoutId/exercises/:exerciseId/sets/reorder',
      ':programId/versions/:versionId/workouts/:workoutId/exercises/:exerciseId/sets/:setId',
    ],
  ] as const)('registers %s %s before %s', (method, literal, parameterized) => {
    const paths = routes()
      .filter((route) => route.method === method)
      .map((route) => route.path);
    const literalIndex = paths.indexOf(`training-programs/${literal}`);
    expect(literalIndex).toBeGreaterThanOrEqual(0);
    expect(paths.indexOf(`training-programs/${parameterized}`)).toBeGreaterThan(literalIndex);
  });

  it('preserves the historic operation IDs, rate-limit budgets and buckets', () => {
    const readOverrides = new Set([
      'TrainingProgramsController_findMany',
      'TrainingProgramVersionsController_findVersions',
      'TrainingProgramVersionsController_findPublishedVersions',
    ]);
    const context = {
      getClass: () => class RenamedController {},
      getHandler: () => function renamedHandler() {},
    } as unknown as ExecutionContext;

    for (const { controller, name, handler } of routes()) {
      const operationId = `${controller.name}_${name}`;
      expect(Reflect.getMetadata('swagger/apiOperation', handler)).toMatchObject({
        operationId,
        tags: ['Training Programs'],
      });
      const usesReadBudget = readOverrides.has(operationId);
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(
        usesReadBudget ? 60 : undefined,
      );
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(
        usesReadBudget ? 60_000 : undefined,
      );
      const generateKey = Reflect.getMetadata(
        'THROTTLER:KEY_GENERATORdefault',
        handler,
      ) as ThrottlerGenerateKeyFunction;
      for (const tracker of ['127.0.0.1', '2001:db8::1']) {
        const historicalKey = createHash('sha256')
          .update(`${controller.name}-${name}-default-${tracker}`)
          .digest('hex');
        expect(generateKey(context, tracker, 'default')).toBe(historicalKey);
      }
    }
  });
});
