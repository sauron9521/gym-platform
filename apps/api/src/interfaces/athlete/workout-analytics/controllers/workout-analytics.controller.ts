import { StableHttpOperation } from '#common/http/stable-http-operation.decorator';
import { RATE_LIMIT_POLICIES } from '#common/rate-limit/rate-limit.policies';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Header, Param, Query, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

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

  @StableHttpOperation(
    'WorkoutAnalyticsController',
    'summary',
    'Workout Analytics',
    RATE_LIMIT_POLICIES.analytics,
  )
  @Get('summary')
  @ApiOkResponse({ schema: workoutAnalyticsSummaryResponseSchema })
  summary(
    @CurrentUser() actor: WorkoutActor,
    @Query({ schema: workoutAnalyticsQuerySchema }) query: WorkoutAnalyticsQuery,
  ) {
    return this.service.summary(actor, query);
  }

  @StableHttpOperation(
    'WorkoutAnalyticsController',
    'personalRecords',
    'Workout Analytics',
    RATE_LIMIT_POLICIES.analytics,
  )
  @Get('personal-records')
  @ApiOkResponse({ schema: workoutAnalyticsPersonalRecordsResponseSchema })
  personalRecords(@CurrentUser() actor: WorkoutActor) {
    return this.service.personalRecords(actor);
  }

  @StableHttpOperation(
    'WorkoutAnalyticsController',
    'previousSets',
    'Workout Analytics',
    RATE_LIMIT_POLICIES.analytics,
  )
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

  @StableHttpOperation(
    'WorkoutAnalyticsController',
    'exercise',
    'Workout Analytics',
    RATE_LIMIT_POLICIES.analytics,
  )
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
