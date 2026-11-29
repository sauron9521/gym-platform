import { RequestMethod } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  MODULE_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';

import { ADMIN_COOKIE_ROUTE } from '#src/common/auth/admin-cookie-route';
import { ExercisesModule } from '#src/modules/exercises/exercises.module';
import { ExerciseTrainerAccessController } from '../../controllers/exercise-trainer-access.controller.js';
import { AthleteExercisesApiModule } from '../../athlete-exercises-api.module.js';

describe('AthleteExercisesApiModule controller registry', () => {
  it('owns the authenticated trainer-access controller and imports the feature', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AthleteExercisesApiModule)).toEqual([
      ExerciseTrainerAccessController,
    ]);
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, AthleteExercisesApiModule)).toEqual([
      ExercisesModule,
    ]);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ExercisesModule)).not.toContain(
      ExerciseTrainerAccessController,
    );
    expect(
      Reflect.getMetadata('authentication:route', ExerciseTrainerAccessController),
    ).toMatchObject({ public: false });
    const adminCookieRoute = Reflect.getMetadata(
      ADMIN_COOKIE_ROUTE,
      ExerciseTrainerAccessController,
    );
    expect(adminCookieRoute).toBeUndefined();
    expect(ExerciseTrainerAccessController.name).toBe('ExerciseTrainerAccessController');
    expect(Reflect.getMetadata(PATH_METADATA, ExerciseTrainerAccessController)).toBe(
      'exercises/:id/trainer-access',
    );
  });

  it.each([
    ['list', RequestMethod.GET, '/', undefined],
    ['grant', RequestMethod.POST, '/', 200],
    ['revoke', RequestMethod.DELETE, ':trainerId', 204],
  ] as const)('preserves %s route, status and global rate limit', (name, method, path, status) => {
    const handler = ExerciseTrainerAccessController.prototype[name];
    expect(handler.name).toBe(name);
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(method);
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(path);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(status);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBeUndefined();
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBeUndefined();
    expect(Reflect.getMetadata('THROTTLER:KEY_GENERATORdefault', handler)).toBeUndefined();
  });

  it('registers exactly the three existing handlers', () => {
    expect(
      Object.getOwnPropertyNames(ExerciseTrainerAccessController.prototype).filter(
        (name) => name !== 'constructor',
      ),
    ).toEqual(['list', 'grant', 'revoke']);
  });
});
