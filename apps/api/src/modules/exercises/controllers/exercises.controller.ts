import { StableHttpOperation } from '#src/common/http/stable-http-operation.decorator';
import { RATE_LIMIT_POLICIES } from '#src/common/rate-limit/rate-limit.policies';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { Authenticate, CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiTags,
  ApiOkResponse,
  ApiCreatedResponse,
} from '@nestjs/swagger';
import {
  archivedExerciseResponseSchema,
  exerciseListResponseSchema,
  exerciseResponseSchema,
  exerciseTaxonomyListResponseSchema,
} from '#src/infra/openapi/response-contracts';

import {
  ExercisesService,
  type ExerciseAccessContext,
  type ExerciseActor,
  type CreateExerciseDto,
  createExerciseSchema,
  type UpdateExerciseDto,
  updateExerciseSchema,
  type QueryExercisesDto,
  queryExercisesSchema,
  exerciseIdSchema,
} from '../public-api.js';
import { TrainerAthletesService } from '#src/modules/trainer-athletes/public-api';

const EMPTY_ACCESS_CONTEXT: ExerciseAccessContext = {
  activeTrainerIds: [],
  activeAthleteIds: [],
};

@ApiTags('Exercises')
@Controller('exercises')
export class ExercisesController {
  constructor(
    private readonly exercisesService: ExercisesService,
    private readonly trainerAthletesService: TrainerAthletesService,
  ) {}

  @StableHttpOperation('ExercisesController', 'findMany', 'Exercises', RATE_LIMIT_POLICIES.read)
  @Get()
  @ApiOkResponse({ schema: exerciseListResponseSchema })
  @Authenticate({ optional: true })
  async findMany(
    @CurrentUser() user: ExerciseActor | null,
    @Query({ schema: queryExercisesSchema })
    query: QueryExercisesDto,
  ) {
    const access = user
      ? await this.trainerAthletesService.getExerciseAccessContext(user)
      : EMPTY_ACCESS_CONTEXT;

    return this.exercisesService.findMany(user, query, access);
  }

  /** Specific routes must precede /:id, which accepts only UUIDs. */
  @StableHttpOperation(
    'ExercisesController',
    'listMuscleGroups',
    'Exercises',
    RATE_LIMIT_POLICIES.read,
  )
  @Get('muscle-groups')
  @ApiOkResponse({ schema: exerciseTaxonomyListResponseSchema })
  @Authenticate({ optional: true })
  listMuscleGroups() {
    return this.exercisesService.listMuscleGroups();
  }

  @StableHttpOperation(
    'ExercisesController',
    'listEquipment',
    'Exercises',
    RATE_LIMIT_POLICIES.read,
  )
  @Get('equipment')
  @ApiOkResponse({ schema: exerciseTaxonomyListResponseSchema })
  @Authenticate({ optional: true })
  listEquipment() {
    return this.exercisesService.listEquipment();
  }

  @StableHttpOperation('ExercisesController', 'findOne', 'Exercises', RATE_LIMIT_POLICIES.read)
  @Get(':id')
  @ApiOkResponse({ schema: exerciseResponseSchema })
  @Authenticate({ optional: true })
  async findOne(
    @Param('id', { schema: exerciseIdSchema }) id: string,
    @CurrentUser() user: ExerciseActor | null,
  ) {
    const access = user
      ? await this.trainerAthletesService.getExerciseAccessContext(user)
      : EMPTY_ACCESS_CONTEXT;

    return this.exercisesService.findOne(id, user, access);
  }

  @StableHttpOperation('ExercisesController', 'create', 'Exercises')
  @Post()
  @ApiCreatedResponse({ schema: exerciseResponseSchema })
  @ApiCookieAuth('sessionCookie')
  @ApiBearerAuth('accessToken')
  create(
    @CurrentUser() user: ExerciseActor,
    @Body({ schema: createExerciseSchema })
    body: CreateExerciseDto,
  ) {
    return this.exercisesService.create(user, body);
  }

  @StableHttpOperation('ExercisesController', 'update', 'Exercises')
  @Patch(':id')
  @ApiOkResponse({ schema: exerciseResponseSchema })
  @ApiCookieAuth('sessionCookie')
  @ApiBearerAuth('accessToken')
  update(
    @Param('id', { schema: exerciseIdSchema }) id: string,
    @CurrentUser() user: ExerciseActor,
    @Body({ schema: updateExerciseSchema })
    body: UpdateExerciseDto,
  ) {
    return this.exercisesService.update(id, user, body);
  }

  @StableHttpOperation('ExercisesController', 'archive', 'Exercises')
  @Delete(':id')
  @ApiOkResponse({ schema: archivedExerciseResponseSchema })
  @ApiCookieAuth('sessionCookie')
  @ApiBearerAuth('accessToken')
  archive(
    @Param('id', { schema: exerciseIdSchema }) id: string,
    @CurrentUser() user: ExerciseActor,
  ) {
    return this.exercisesService.archive(id, user);
  }
}
