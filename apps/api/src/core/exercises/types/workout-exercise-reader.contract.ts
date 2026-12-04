import type { Prisma } from '#prisma/client';

import type { workoutExerciseReferenceSelect } from '../selects/exercise.select.js';
import type { ExerciseAccessContext, ExerciseActor } from './exercise.types.js';

/** Read-only exercise eligibility for workout creation; callers recheck within their write transaction. */
export interface WorkoutExerciseReader {
  findAvailableForWorkout(
    actor: ExerciseActor,
    exerciseIds: string[],
    access: ExerciseAccessContext,
  ): Promise<Prisma.ExerciseGetPayload<{ select: typeof workoutExerciseReferenceSelect }>[]>;
}

export const WORKOUT_EXERCISE_READER = Symbol('WORKOUT_EXERCISE_READER');
