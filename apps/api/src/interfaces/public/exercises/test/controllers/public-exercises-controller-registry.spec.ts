import { createHash } from 'node:crypto';
import { RequestMethod, type ExecutionContext } from '@nestjs/common';
import type { ThrottlerGenerateKeyFunction } from '@nestjs/throttler';
import { METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';

import { PublicExercisesController } from '../../controllers/public-exercises.controller.js';
import { ExercisesModule } from '#core/exercises/exercises.module';
import { TrainerAthleteRelationshipsModule } from '#core/trainer-athlete-relationships/trainer-athlete-relationships.module';
import { PublicExercisesApiModule } from '../../public-exercises-api.module.js';

describe('PublicExercisesApiModule controller registry', () => {
  const controllers = [PublicExercisesController];

  it('owns the catalog reads and imports their existing providers', () => {
    const registered: unknown[] = Reflect.getMetadata(
      MODULE_METADATA.CONTROLLERS,
      PublicExercisesApiModule,
    );
    expect(registered).toEqual(controllers);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ExercisesModule)).not.toContain(
      PublicExercisesController,
    );
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, PublicExercisesApiModule)).toEqual([
      ExercisesModule,
      TrainerAthleteRelationshipsModule,
    ]);
    expect(Reflect.getMetadata(PATH_METADATA, PublicExercisesController)).toBe('exercises');
  });

  it('registers exactly four unique HTTP verb/path combinations', () => {
    const routes = controllers.flatMap((controller) => {
      const prefix = Reflect.getMetadata(PATH_METADATA, controller) as string;
      return Object.getOwnPropertyNames(controller.prototype)
        .filter((name) => name !== 'constructor')
        .map((name) => {
          const action = Object.getOwnPropertyDescriptor(controller.prototype, name)?.value as (
            ...args: unknown[]
          ) => unknown;
          const method = Reflect.getMetadata(METHOD_METADATA, action) as RequestMethod | undefined;
          const path = Reflect.getMetadata(PATH_METADATA, action) as string | undefined;
          expect(method, `Missing method on ${controller.name}.${name}`).toBeDefined();
          expect(path, `Missing path on ${controller.name}.${name}`).toBeDefined();
          return `${method}:${prefix}/${path}`;
        });
    });
    expect(routes).toHaveLength(4);
    expect(new Set(routes).size).toBe(routes.length);
    expect(routes).toEqual([
      `${RequestMethod.GET}:exercises//`,
      `${RequestMethod.GET}:exercises/muscle-groups`,
      `${RequestMethod.GET}:exercises/equipment`,
      `${RequestMethod.GET}:exercises/:id`,
    ]);
    expect(routes).toContain(`${RequestMethod.GET}:exercises/muscle-groups`);
    expect(routes).toContain(`${RequestMethod.GET}:exercises/equipment`);
    expect(routes).toContain(`${RequestMethod.GET}:exercises/:id`);
  });

  it.each([
    ['findMany', 60],
    ['listMuscleGroups', 60],
    ['listEquipment', 60],
    ['findOne', 60],
  ] as const)('pins %s operation identity and throttler bucket', (name, limit) => {
    const handler = PublicExercisesController.prototype[name];
    expect(Reflect.getMetadata('authentication:route', handler)).toMatchObject({ optional: true });
    expect(Reflect.getMetadata('swagger/apiOperation', handler)).toMatchObject({
      operationId: `ExercisesController_${name}`,
      tags: ['Exercises'],
    });
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(limit);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(
      limit === undefined ? undefined : 60_000,
    );
    const generateKey = Reflect.getMetadata(
      'THROTTLER:KEY_GENERATORdefault',
      handler,
    ) as ThrottlerGenerateKeyFunction;
    expect(generateKey).toBeTypeOf('function');
    const moved = {
      getClass: () => class RenamedController {},
      getHandler: () => function renamedHandler() {},
    } as unknown as ExecutionContext;
    for (const tracker of ['127.0.0.1', '2001:db8::1']) {
      expect(generateKey(moved, tracker, 'default')).toBe(
        createHash('sha256').update(`ExercisesController-${name}-default-${tracker}`).digest('hex'),
      );
    }
  });
});
