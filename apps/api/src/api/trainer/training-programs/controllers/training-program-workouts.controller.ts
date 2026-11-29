import { StableHttpOperation } from '#src/common/http/stable-http-operation.decorator';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';

import { trainingProgramVersionResponseSchema } from '#src/infra/openapi/response-contracts';

import {
  TrainingProgramsService,
  createTrainingProgramWorkoutSchema,
  trainingProgramIdSchema,
  trainingProgramVersionIdSchema,
  trainingProgramWorkoutIdSchema,
  type CreateTrainingProgramWorkoutDto,
  type TrainingProgramActor,
  type UpdateTrainingProgramWorkoutDto,
  updateTrainingProgramWorkoutSchema,
} from '#src/modules/training-programs/public-api';

/** Manage workouts inside a training-program version without changing public route paths. */
@ApiTags('Training Programs')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('training-programs')
@Authenticate()
export class TrainingProgramWorkoutsController {
  constructor(private readonly trainingProgramsService: TrainingProgramsService) {}

  // WORKOUTS INSIDE PROGRAM VERSION

  @StableHttpOperation('TrainingProgramWorkoutsController', 'createWorkout', 'Training Programs')
  @Post(':programId/versions/:versionId/workouts')
  @ApiCreatedResponse({ schema: trainingProgramVersionResponseSchema })
  createWorkout(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @CurrentUser() actor: TrainingProgramActor,
    @Body({ schema: createTrainingProgramWorkoutSchema })
    body: CreateTrainingProgramWorkoutDto,
  ) {
    return this.trainingProgramsService.createWorkout(actor, programId, versionId, body);
  }

  @StableHttpOperation('TrainingProgramWorkoutsController', 'updateWorkout', 'Training Programs')
  @Patch(':programId/versions/:versionId/workouts/:workoutId')
  @ApiOkResponse({ schema: trainingProgramVersionResponseSchema })
  updateWorkout(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @Param('workoutId', { schema: trainingProgramWorkoutIdSchema })
    workoutId: string,
    @CurrentUser() actor: TrainingProgramActor,
    @Body({ schema: updateTrainingProgramWorkoutSchema })
    body: UpdateTrainingProgramWorkoutDto,
  ) {
    return this.trainingProgramsService.updateWorkout(actor, programId, versionId, workoutId, body);
  }

  @StableHttpOperation('TrainingProgramWorkoutsController', 'deleteWorkout', 'Training Programs')
  @Delete(':programId/versions/:versionId/workouts/:workoutId')
  @ApiOkResponse({ schema: trainingProgramVersionResponseSchema })
  deleteWorkout(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @Param('workoutId', { schema: trainingProgramWorkoutIdSchema })
    workoutId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.deleteWorkout(actor, programId, versionId, workoutId);
  }
}
