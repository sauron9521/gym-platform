import { StableHttpOperation } from '#src/common/http/stable-http-operation.decorator';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { trainingAssignmentResponseSchema } from '#src/infra/openapi/response-contracts';

import {
  TrainingProgramsService,
  trainingProgramAssignmentIdSchema,
  type TrainingProgramActor,
} from '#src/modules/training-programs/public-api';

@ApiTags('Training Programs')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('training-programs')
@Authenticate()
export class AthleteTrainingProgramAssignmentsController {
  constructor(private readonly trainingProgramsService: TrainingProgramsService) {}

  @StableHttpOperation(
    'TrainingProgramAssignmentsController',
    'completeAssignment',
    'Training Programs',
  )
  @Post('assignments/:assignmentId/complete')
  @ApiOkResponse({ schema: trainingAssignmentResponseSchema })
  @HttpCode(HttpStatus.OK)
  completeAssignment(
    @Param('assignmentId', {
      schema: trainingProgramAssignmentIdSchema,
    })
    assignmentId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.completeAssignment(assignmentId, actor);
  }
}
