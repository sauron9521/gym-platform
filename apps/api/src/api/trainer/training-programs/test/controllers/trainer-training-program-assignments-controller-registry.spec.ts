import { createHash } from 'node:crypto';
import { HttpStatus, RequestMethod, type ExecutionContext } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  MODULE_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import type { ThrottlerGenerateKeyFunction } from '@nestjs/throttler';

import { TrainerTrainingProgramAssignmentsController } from '../../controllers/training-program-assignments.controller.js';
import { TrainerTrainingProgramsApiModule } from '../../trainer-training-programs-api.module.js';

describe('TrainerTrainingProgramsApiModule controller registry', () => {
  it('registers only the assignment commands controller in the Trainer leaf', () => {
    expect(
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, TrainerTrainingProgramsApiModule),
    ).toEqual([TrainerTrainingProgramAssignmentsController]);
    expect(Reflect.getMetadata(PATH_METADATA, TrainerTrainingProgramAssignmentsController)).toBe(
      'training-programs',
    );
    expect(
      Object.getOwnPropertyNames(TrainerTrainingProgramAssignmentsController.prototype),
    ).toEqual(['constructor', 'cancelAssignment', 'assignVersionToAthlete']);
  });

  it.each([
    ['cancelAssignment', 'assignments/:assignmentId/cancel', HttpStatus.OK],
    ['assignVersionToAthlete', ':programId/versions/:versionId/assignments', undefined],
  ] as const)(
    'preserves the POST route and operation identity for %s',
    (name, path, explicitStatus) => {
      const handler = TrainerTrainingProgramAssignmentsController.prototype[name];
      expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(path);
      expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(RequestMethod.POST);
      expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(explicitStatus);
      expect(Reflect.getMetadata('swagger/apiOperation', handler)).toMatchObject({
        operationId: `TrainingProgramAssignmentsController_${name}`,
        tags: ['Training Programs'],
      });
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBeUndefined();
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBeUndefined();
      const key = Reflect.getMetadata(
        'THROTTLER:KEY_GENERATORdefault',
        handler,
      ) as ThrottlerGenerateKeyFunction;
      for (const tracker of ['127.0.0.1', '2001:db8::1']) {
        expect(key({} as ExecutionContext, tracker, 'default')).toBe(
          createHash('sha256')
            .update(`TrainingProgramAssignmentsController-${name}-default-${tracker}`)
            .digest('hex'),
        );
      }
    },
  );
});
