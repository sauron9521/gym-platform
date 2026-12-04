import { RateLimit } from '#common/rate-limit/rate-limit.policies';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Header, Param, Query, VERSION_NEUTRAL } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import {
  WorkoutAnalyticsService,
  analyticsExerciseIdSchema,
  previousSetsQuerySchema,
  workoutAnalyticsQuerySchema,
  type WorkoutAnalyticsQuery,
  type WorkoutActor,
  previousWorkoutSetsResponseSchema,
  workoutAnalyticsExerciseResponseSchema,
  workoutAnalyticsPersonalRecordsResponseSchema,
  workoutAnalyticsSummaryResponseSchema,
} from '#core/workout-analytics/public-api';

@Authenticate()
@ApiTags('Workout Analytics')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller({ path: 'workout-analytics', version: [VERSION_NEUTRAL, '1'] })
export class WorkoutAnalyticsController {
  constructor(private readonly service: WorkoutAnalyticsService) {}

  @RateLimit('analytics')
  @ApiOperation({ operationId: 'WorkoutAnalyticsController_summary', summary: undefined })
  @Get('summary')
  @ApiOkResponse({ schema: workoutAnalyticsSummaryResponseSchema })
  summary(
    @CurrentUser() actor: WorkoutActor,
    @Query({ schema: workoutAnalyticsQuerySchema }) query: WorkoutAnalyticsQuery,
  ) {
    return this.service.summary(actor, query);
  }

  @RateLimit('analytics')
  @ApiOperation({ operationId: 'WorkoutAnalyticsController_personalRecords', summary: undefined })
  @Get('personal-records')
  @ApiOkResponse({ schema: workoutAnalyticsPersonalRecordsResponseSchema })
  personalRecords(@CurrentUser() actor: WorkoutActor) {
    return this.service.personalRecords(actor);
  }

  @RateLimit('analytics')
  @ApiOperation({ operationId: 'WorkoutAnalyticsController_previousSets', summary: undefined })
  @Get('exercises/:exerciseId/previous-sets')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ schema: previousWorkoutSetsResponseSchema })
  previousSets(
    @CurrentUser() actor: WorkoutActor,
    @Param('exerciseId', { schema: analyticsExerciseIdSchema }) exerciseId: string,
    @Query({ schema: previousSetsQuerySchema }) _query: Record<string, never>,
  ) {
    return this.service.previousSets(actor, exerciseId);
  }

  @RateLimit('analytics')
  @ApiOperation({ operationId: 'WorkoutAnalyticsController_exercise', summary: undefined })
  @Get('exercises/:exerciseId')
  @ApiOkResponse({ schema: workoutAnalyticsExerciseResponseSchema })
  exercise(
    @CurrentUser() actor: WorkoutActor,
    @Param('exerciseId', { schema: analyticsExerciseIdSchema }) exerciseId: string,
    @Query({ schema: workoutAnalyticsQuerySchema }) query: WorkoutAnalyticsQuery,
  ) {
    return this.service.exercise(actor, exerciseId, query);
  }
}
