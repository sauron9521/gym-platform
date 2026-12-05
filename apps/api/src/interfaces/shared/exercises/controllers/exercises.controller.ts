import { StableHttpOperation } from '#common/http/stable-http-operation.decorator';
import {
  Body,
  Controller,
  Delete,
  Param,
  Patch,
  Post,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiTags,
  ApiOkResponse,
  ApiCreatedResponse,
} from '@nestjs/swagger';
import {
  archivedExerciseResponseSchema,
  exerciseResponseSchema,
} from '#infra/openapi/response-contracts';
import {
  ExercisesService,
  type ExerciseActor,
  type CreateExerciseDto,
  createExerciseSchema,
  type UpdateExerciseDto,
  updateExerciseSchema,
  exerciseIdSchema,
} from '#core/exercises/public-api';

@ApiTags('Exercises')
@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercisesService: ExercisesService) {}

  @StableHttpOperation('ExercisesController', 'create', 'Exercises')
  @Version([VERSION_NEUTRAL, '1'])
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
  @Version([VERSION_NEUTRAL, '1'])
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
  @Version([VERSION_NEUTRAL, '1'])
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
