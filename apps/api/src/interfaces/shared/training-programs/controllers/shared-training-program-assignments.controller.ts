import { StableHttpOperation } from '#common/http/stable-http-operation.decorator';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Param, Query, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import {
  trainingAssignmentListResponseSchema,
  trainingAssignmentPublicDetailsResponseSchema,
} from '#infra/openapi/response-contracts';

import {
  TrainingProgramsService,
  queryTrainingProgramAssignmentsSchema,
  trainingProgramAssignmentIdSchema,
  type QueryTrainingProgramAssignmentsDto,
  type TrainingProgramActor,
} from '#core/training-programs/public-api';

@ApiTags('Training Programs')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('training-programs')
@Authenticate()
export class SharedTrainingProgramAssignmentsController {
  constructor(private readonly trainingProgramsService: TrainingProgramsService) {}

  @StableHttpOperation(
    'TrainingProgramAssignmentsController',
    'findManyAssignments',
    'Training Programs',
  )
  @Version([VERSION_NEUTRAL, '1'])
  @Get('assignments')
  @ApiOkResponse({ schema: trainingAssignmentListResponseSchema })
  findManyAssignments(
    @CurrentUser() actor: TrainingProgramActor,
    @Query({ schema: queryTrainingProgramAssignmentsSchema })
    query: QueryTrainingProgramAssignmentsDto,
  ) {
    return this.trainingProgramsService.findManyAssignments(actor, query);
  }

  @StableHttpOperation(
    'TrainingProgramAssignmentsController',
    'findOneAssignment',
    'Training Programs',
  )
  @Version([VERSION_NEUTRAL, '1'])
  @Get('assignments/:assignmentId')
  @ApiOkResponse({ schema: trainingAssignmentPublicDetailsResponseSchema })
  findOneAssignment(
    @Param('assignmentId', {
      schema: trainingProgramAssignmentIdSchema,
    })
    assignmentId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.findOneAssignmentDetails(assignmentId, actor);
  }
}
