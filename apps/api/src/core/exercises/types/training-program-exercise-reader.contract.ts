import type { ExerciseType } from '#prisma/client';

import type { ExerciseActor } from './exercise.types.js';

/** Exercise eligibility for training program editing; no write operations. */
export interface TrainingProgramExerciseReader {
  findAvailableForTrainingProgram(
    id: string,
    actor: ExerciseActor,
  ): Promise<{ id: string; name: string; exerciseType: ExerciseType }>;
}

export const TRAINING_PROGRAM_EXERCISE_READER = Symbol('TRAINING_PROGRAM_EXERCISE_READER');
