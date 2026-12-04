import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ACCOUNT_CAPABILITIES_READER,
  type AccountCapabilityChecks,
} from '#core/accounts/public-api';
import { trainerOwnedProgramWhere } from '../policies/training-program-owner-read.policy.js';
import { TrainingProgramCrudRepository } from '../repositories/training-program-crud.repository.js';
import { TrainingProgramVersionRepository } from '../repositories/training-program-version.repository.js';

import type { TrainingProgramActor } from '../types/training-program.types.js';

@Injectable()
export class TrainingProgramAccessService {
  constructor(
    private readonly crudRepository: TrainingProgramCrudRepository,
    private readonly versionRepository: TrainingProgramVersionRepository,
    @Inject(ACCOUNT_CAPABILITIES_READER)
    private readonly accountCapabilities: Pick<
      AccountCapabilityChecks,
      'getAccountCapabilities' | 'hasTrainerCapability'
    >,
  ) {}

  /** Check the persisted account on every operation, not an outdated session role. */
  async assertTrainer(actor: TrainingProgramActor): Promise<void> {
    if (!(await this.accountCapabilities.hasTrainerCapability(actor.id))) {
      throw new ForbiddenException('Only active trainers can manage training programs');
    }
  }

  /** Fresh persisted account check for read/list access; no session role gating. */
  async assertAssignmentParticipant(actor: TrainingProgramActor): Promise<void> {
    const capabilities = await this.accountCapabilities.getAccountCapabilities(actor.id);
    if (!capabilities.athlete || capabilities.admin) {
      throw new ForbiddenException('Only active participants can access program assignments');
    }
  }

  async assertEditableDraft(actor: TrainingProgramActor, programId: string, versionId: string) {
    await this.assertTrainer(actor);

    const program = await this.crudRepository.findProgramById(
      programId,
      trainerOwnedProgramWhere(actor.id),
    );

    if (!program) {
      throw new NotFoundException('Training program not found.');
    }

    if (program.status === 'ARCHIVED') {
      throw new ConflictException('Archived programs cannot be modified.');
    }

    const version = await this.versionRepository.findVersionForEditing(versionId, {
      programId,
      program: trainerOwnedProgramWhere(actor.id),
    });

    if (!version) {
      throw new NotFoundException('Program version not found.');
    }

    if (version.status !== 'DRAFT') {
      throw new ConflictException('Only draft versions can be modified.');
    }

    return version;
  }

  async assertEditableWorkout(
    actor: TrainingProgramActor,
    programId: string,
    versionId: string,
    workoutId: string,
  ) {
    const version = await this.assertEditableDraft(actor, programId, versionId);

    const workout = version.workouts.find((item) => item.id === workoutId);

    if (!workout) {
      throw new NotFoundException('Workout not found.');
    }

    return workout;
  }

  async assertEditableProgramExercise(
    actor: TrainingProgramActor,
    programId: string,
    versionId: string,
    workoutId: string,
    programExerciseId: string,
  ) {
    const workout = await this.assertEditableWorkout(actor, programId, versionId, workoutId);

    const exercise = workout.exercises.find((item) => item.id === programExerciseId);

    if (!exercise) {
      throw new NotFoundException('Program exercise not found.');
    }

    return exercise;
  }
}
