import { Authenticate, CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';

import { RateLimit } from '#src/common/rate-limit/rate-limit.policies';
import {
  publishedTrainingProgramVersionsResponseSchema,
  trainingProgramVersionResponseSchema,
  trainingProgramVersionListItemSchema,
} from '#src/infra/openapi/response-contracts';

import {
  TrainingProgramsService,
  queryPublishedTrainingProgramVersionsSchema,
  trainingProgramIdSchema,
  trainingProgramVersionIdSchema,
  type QueryPublishedTrainingProgramVersionsDto,
  type TrainingProgramActor,
  type UpdateTrainingProgramDraftDto,
  updateTrainingProgramDraftSchema,
} from '../public-api.js';

@ApiTags('Training Programs')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('training-programs')
@Authenticate()
export class TrainingProgramVersionsController {
  constructor(private readonly trainingProgramsService: TrainingProgramsService) {}

  // VERSIONS

  @Get(':programId/versions')
  @RateLimit('read')
  @ApiOkResponse({ schema: { type: 'array', items: trainingProgramVersionListItemSchema } })
  findVersions(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.findVersions(programId, actor);
  }

  @Get(':programId/published-versions')
  @RateLimit('read')
  @ApiOkResponse({ schema: publishedTrainingProgramVersionsResponseSchema })
  findPublishedVersions(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @CurrentUser() actor: TrainingProgramActor,
    @Query({ schema: queryPublishedTrainingProgramVersionsSchema })
    query: QueryPublishedTrainingProgramVersionsDto,
  ) {
    return this.trainingProgramsService.findPublishedVersions(programId, actor, query);
  }

  @Post(':programId/versions/drafts')
  @ApiCreatedResponse({ schema: trainingProgramVersionResponseSchema })
  createNextDraft(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.createNextDraft(programId, actor);
  }

  @Get(':programId/versions/:versionId')
  @ApiOkResponse({ schema: trainingProgramVersionResponseSchema })
  findVersion(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.findVersion(programId, versionId, actor);
  }

  @Patch(':programId/versions/:versionId')
  @ApiOkResponse({ schema: trainingProgramVersionResponseSchema })
  updateDraftVersion(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @CurrentUser() actor: TrainingProgramActor,
    @Body({ schema: updateTrainingProgramDraftSchema })
    body: UpdateTrainingProgramDraftDto,
  ) {
    return this.trainingProgramsService.updateDraftVersion(programId, versionId, actor, body);
  }

  @Post(':programId/versions/:versionId/publish')
  @ApiOkResponse({ schema: trainingProgramVersionResponseSchema })
  @HttpCode(HttpStatus.OK)
  publishVersion(
    @Param('programId', { schema: trainingProgramIdSchema })
    programId: string,
    @Param('versionId', { schema: trainingProgramVersionIdSchema })
    versionId: string,
    @CurrentUser() actor: TrainingProgramActor,
  ) {
    return this.trainingProgramsService.publishVersion(programId, versionId, actor);
  }
}
