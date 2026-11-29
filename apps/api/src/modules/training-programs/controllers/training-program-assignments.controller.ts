import { StableHttpOperation } from '#src/common/http/stable-http-operation.decorator';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';

import {
  trainingAssignmentResponseSchema,
  trainingAssignmentListResponseSchema,
  trainingAssignmentPublicDetailsResponseSchema,
} from '#src/infra/openapi/response-contracts';

import {
  TrainingProgramsService,
  cancelTrainingProgramAssignmentSchema,
  createTrainingProgramAssignmentSchema,
  queryTrainingProgramAssignmentsSchema,
  trainingProgramAssignmentIdSchema,
  trainingProgramIdSchema,
  trainingProgramVersionIdSchema,
  type CancelTrainingProgramAssignmentDto,
  type CreateTrainingProgramAssignmentDto,
  type QueryTrainingProgramAssignmentsDto,
  type TrainingProgramActor,
} from '../public-api.js';

/**
 * Assignment endpoints must be registered ahead of the dynamic :programId
 * routes handled by TrainingProgramsController.
 */
@ApiTags('Training Programs')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('training-programs')
@Authenticate()
export class TrainingProgramAssignmentsController {
  constructor(private readonly trainingProgramsService: TrainingProgramsService) {}

  // ASSIGNMENTS

  @StableHttpOperation(
    'TrainingProgramAssignmentsController',
    'findManyAssignments',
    'Training Programs',
  )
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
