import { StableHttpOperation } from '#src/common/http/stable-http-operation.decorator';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';

import { trainingAssignmentResponseSchema } from '#src/infra/openapi/response-contracts';

import {
  TrainingProgramsService,
  cancelTrainingProgramAssignmentSchema,
  createTrainingProgramAssignmentSchema,
  trainingProgramAssignmentIdSchema,
  trainingProgramIdSchema,
  trainingProgramVersionIdSchema,
  type CancelTrainingProgramAssignmentDto,
  type CreateTrainingProgramAssignmentDto,
  type TrainingProgramActor,
} from '#src/modules/training-programs/public-api';

@ApiTags('Training Programs')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('training-programs')
@Authenticate()
export class TrainerTrainingProgramAssignmentsController {
  constructor(private readonly trainingProgramsService: TrainingProgramsService) {}

  @StableHttpOperation(
    'TrainingProgramAssignmentsController',
    'cancelAssignment',
    'Training Programs',
  )
  @Post('assignments/:assignmentId/cancel')
  @ApiOkResponse({ schema: trainingAssignmentResponseSchema })
  @HttpCode(HttpStatus.OK)
  cancelAssignment(
    @Param('assignmentId', {
      schema: trainingProgramAssignmentIdSchema,
    })
    assignmentId: string,
    @CurrentUser() actor: TrainingProgramActor,
    @Body({ schema: cancelTrainingProgramAssignmentSchema })
    body: CancelTrainingProgramAssignmentDto,
  ) {
    return this.trainingProgramsService.cancelAssignment(assignmentId, actor, body ?? {});
  }

  @StableHttpOperation(
    'TrainingProgramAssignmentsController',
    'assignVersionToAthlete',
    'Training Programs',
  )
  @Post(':programId/versions/:versionId/assignments')
  @ApiCreatedResponse({ schema: trainingAssignmentResponseSchema })
  assignVersionToAthlete(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @CurrentUser() actor: TrainingProgramActor,
    @Body({ schema: createTrainingProgramAssignmentSchema })
    body: CreateTrainingProgramAssignmentDto,
  ) {
    return this.trainingProgramsService.assignVersionToAthlete(actor, programId, versionId, body);
  }
}
