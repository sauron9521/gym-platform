import { Controller, Get, Param, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { RateLimit } from '#common/rate-limit/rate-limit.policies';
import {
  TrainerDashboardService,
  type TrainerAthleteActor,
  trainerAthleteIdSchema,
  trainerDashboardOverviewResponse,
  trainerClientProgressResponse,
} from '#core/trainer-athlete-relationships/public-api';

@ApiTags('Trainer Dashboard')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('trainer-dashboard')
@Authenticate()
export class TrainerDashboardController {
  constructor(private readonly dashboard: TrainerDashboardService) {}

  @Get('overview')
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'TrainerDashboardController_overview', summary: undefined })
  @RateLimit('read')
  @ApiOkResponse({ schema: trainerDashboardOverviewResponse })
  overview(@CurrentUser() user: TrainerAthleteActor) {
    return this.dashboard.overview(user);
  }

  @Get('clients/:relationId/progress')
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'TrainerDashboardController_clientProgress', summary: undefined })
  @RateLimit('read')
  @ApiOkResponse({ schema: trainerClientProgressResponse })
  clientProgress(
    @CurrentUser() user: TrainerAthleteActor,
    @Param('relationId', { schema: trainerAthleteIdSchema }) relationId: string,
  ) {
    return this.dashboard.clientProgress(user, relationId);
  }
}
