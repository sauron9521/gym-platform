import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import {
  BodyMeasurementsService,
  BodyMeasurementStatisticsService,
  bodyMeasurementStatisticsQuerySchema,
  type BodyMeasurementStatisticsQueryDto,
  bodyMeasurementIdSchema,
  createBodyMeasurementSchema,
  queryBodyMeasurementsSchema,
  updateBodyMeasurementSchema,
  type CreateBodyMeasurementDto,
  type QueryBodyMeasurementsDto,
  type UpdateBodyMeasurementDto,
} from '#core/body-measurements/public-api';

import {
  bodyMeasurementResponseSchema,
  bodyMeasurementListResponseSchema,
} from '#infra/openapi/response-contracts';

type UserActor = { id: string };

@Authenticate()
@ApiTags('Body Measurements')
@ApiCookieAuth('sessionCookie')
@ApiBearerAuth('accessToken')
@Controller('body-measurements')
export class BodyMeasurementsController {
  constructor(
    private readonly service: BodyMeasurementsService,
    private readonly statisticsService: BodyMeasurementStatisticsService,
  ) {}

  @Post()
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'BodyMeasurementsController_create', summary: undefined })
  @ApiCreatedResponse({
    description: 'Created body measurement; metrics are numbers or null.',
    schema: bodyMeasurementResponseSchema,
  })
  create(
    @CurrentUser() actor: UserActor,
    @Body({ schema: createBodyMeasurementSchema }) input: CreateBodyMeasurementDto,
  ) {
    return this.service.create(actor.id, input);
  }

  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'BodyMeasurementsController_findMany', summary: undefined })
  @Get()
  @ApiOkResponse({
    description: 'Paginated body measurement history.',
    schema: bodyMeasurementListResponseSchema,
  })
  findMany(
    @CurrentUser() actor: UserActor,
    @Query({ schema: queryBodyMeasurementsSchema }) query: QueryBodyMeasurementsDto,
  ) {
    return this.service.findMany(actor.id, query);
  }

  /** Must appear before the dynamic :id route. */
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'BodyMeasurementsController_statistics', summary: undefined })
  @Get('statistics')
  @ApiOkResponse({
    description:
      'First/latest metric values, differences over 7/30/90 days and a UTC daily chart series.',
    schema: {
      type: 'object',
      required: ['metric', 'unit', 'range', 'asOf', 'overall', 'changes', 'series'],
      properties: {
        metric: {
          type: 'string',
          enum: ['weightKg', 'bodyFatPct', 'chestCm', 'waistCm', 'hipsCm', 'armCm', 'thighCm'],
        },
        unit: { type: 'string', enum: ['kg', '%', 'cm'] },
        range: { type: 'string', enum: ['7d', '30d', '90d'] },
        asOf: { type: 'string', format: 'date-time' },
        first: {
          type: 'object',
          nullable: true,
          properties: {
            id: { type: 'string', format: 'uuid' },
            measuredAt: { type: 'string', format: 'date-time' },
            value: { type: 'number' },
          },
        },
        latest: {
          type: 'object',
          nullable: true,
          properties: {
            id: { type: 'string', format: 'uuid' },
            measuredAt: { type: 'string', format: 'date-time' },
            value: { type: 'number' },
          },
        },
        overall: {
          type: 'object',
          properties: {
            delta: { type: 'number', nullable: true },
            percentChange: { type: 'number', nullable: true },
          },
        },
        changes: {
          type: 'object',
          description:
            'Keys: 7d, 30d, 90d. Each includes nullable baseline, delta and percentChange.',
          additionalProperties: true,
        },
        series: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              measuredAt: { type: 'string', format: 'date-time' },
              value: { type: 'number' },
            },
          },
        },
      },
    },
  })
  statistics(
    @CurrentUser() actor: UserActor,
    @Query({ schema: bodyMeasurementStatisticsQuerySchema })
    query: BodyMeasurementStatisticsQueryDto,
  ) {
    return this.statisticsService.getStatistics(actor.id, query);
  }

  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'BodyMeasurementsController_findOne', summary: undefined })
  @Get(':id')
  @ApiOkResponse({ description: 'Body measurement.', schema: bodyMeasurementResponseSchema })
  findOne(
    @CurrentUser() actor: UserActor,
    @Param('id', { schema: bodyMeasurementIdSchema }) id: string,
  ) {
    return this.service.findOne(actor.id, id);
  }

  @Patch(':id')
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'BodyMeasurementsController_update', summary: undefined })
  @ApiOkResponse({
    description: 'Updated body measurement.',
    schema: bodyMeasurementResponseSchema,
  })
  update(
    @CurrentUser() actor: UserActor,
    @Param('id', { schema: bodyMeasurementIdSchema }) id: string,
    @Body({ schema: updateBodyMeasurementSchema }) input: UpdateBodyMeasurementDto,
  ) {
    return this.service.update(actor.id, id, input);
  }

  @Delete(':id')
  @Version([VERSION_NEUTRAL, '1'])
  @ApiOperation({ operationId: 'BodyMeasurementsController_remove', summary: undefined })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() actor: UserActor,
    @Param('id', { schema: bodyMeasurementIdSchema }) id: string,
  ) {
    return this.service.remove(actor.id, id);
  }
}
