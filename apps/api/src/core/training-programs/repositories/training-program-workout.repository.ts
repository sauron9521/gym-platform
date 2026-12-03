import { Inject, Injectable } from '@nestjs/common';
import {
  ACCOUNT_CAPABILITIES_READER,
  type TrainerCapabilityWriteCheck,
} from '#core/accounts/public-api';
import { PrismaService } from '#infra/database/index';
import { trainingProgramVersionSelect } from '../selects/training-program-version.select.js';

import type {
  CreateTrainingProgramWorkoutInput,
  UpdateTrainingProgramWorkoutInput,
} from '../types/training-program.types.js';

@Injectable()
export class TrainingProgramWorkoutRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ACCOUNT_CAPABILITIES_READER)
    private readonly accountCapabilities: TrainerCapabilityWriteCheck,
  ) {}

  async createWorkout(
    programId: string,
    versionId: string,
    trainerId: string,
    input: CreateTrainingProgramWorkoutInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.accountCapabilities.assertTrainerCapabilityForWrite(tx, trainerId);
      return tx.trainingProgramVersion.update({
        where: {
          id: versionId,
          programId,
          status: 'DRAFT',
          program: { trainerId },
        },
        data: {
          updatedAt: new Date(),
          workouts: {
            create: input,
          },
        },
        select: trainingProgramVersionSelect,
      });
    });
  }

  async updateWorkout(
    programId: string,
    versionId: string,
    trainerId: string,
    workoutId: string,
    input: UpdateTrainingProgramWorkoutInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.accountCapabilities.assertTrainerCapabilityForWrite(tx, trainerId);
      return tx.trainingProgramVersion.update({
        where: {
          id: versionId,
          programId,
          status: 'DRAFT',
          program: { trainerId },
        },
        data: {
          updatedAt: new Date(),
          workouts: {
            update: {
              where: { id: workoutId },
              data: input,
            },
          },
        },
        select: trainingProgramVersionSelect,
      });
    });
  }

  async deleteWorkout(programId: string, versionId: string, trainerId: string, workoutId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.accountCapabilities.assertTrainerCapabilityForWrite(tx, trainerId);
      return tx.trainingProgramVersion.update({
        where: {
          id: versionId,
          programId,
          status: 'DRAFT',
          program: { trainerId },
        },
        data: {
          updatedAt: new Date(),
          workouts: {
            delete: { id: workoutId },
          },
        },
        select: trainingProgramVersionSelect,
      });
    });
  }
}
