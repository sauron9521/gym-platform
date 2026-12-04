import { type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { enableUriVersioning } from '#common/http/uri-versioning';
import { RATE_LIMIT_POLICIES } from '#common/rate-limit/rate-limit.policies';
import { ExercisesService } from '#core/exercises/public-api';
import { TrainerAthletesService } from '#core/trainer-athlete-relationships/public-api';
import { PublicExercisesController } from '#interfaces/public/exercises/controllers/public-exercises.controller';

let app: INestApplication;
const muscleGroups = [{ id: 'chest-id', slug: 'chest', name: 'Chest' }];
const listMuscleGroups = vi.fn().mockResolvedValue(muscleGroups);
const listEquipment = vi.fn().mockResolvedValue([]);

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot({ throttlers: [{ ...RATE_LIMIT_POLICIES.global }] })],
    controllers: [PublicExercisesController],
    providers: [
      { provide: APP_GUARD, useClass: ThrottlerGuard },
      { provide: ExercisesService, useValue: { listMuscleGroups, listEquipment } },
      { provide: TrainerAthletesService, useValue: {} },
    ],
  }).compile();

  app = moduleRef.createNestApplication();
  enableUriVersioning(app);
  await app.init();
});

afterAll(async () => {
  await app?.close();
});

it('shares one read budget between the legacy and v1 muscle group routes', async () => {
  const server = app.getHttpServer();
  const legacy = '/exercises/muscle-groups';
  const versioned = '/v1/exercises/muscle-groups';
  const { limit } = RATE_LIMIT_POLICIES.read;

  for (let index = 0; index < limit; index++) {
    const path = index % 2 === 0 ? legacy : versioned;
    await request(server).get(path).expect(200, muscleGroups);
  }

  await request(server).get(legacy).expect(429);
  await request(server).get(versioned).expect(429);
  expect(listMuscleGroups).toHaveBeenCalledTimes(limit);

  await request(server).get('/exercises/equipment').expect(200, []);
  expect(listEquipment).toHaveBeenCalledOnce();
}, 20_000);
