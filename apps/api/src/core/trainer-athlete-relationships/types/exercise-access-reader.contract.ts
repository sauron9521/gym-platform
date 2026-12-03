import type { ExerciseAccessContext } from '#core/exercises/public-api';
import type { TrainerAthleteActor } from './trainer-athlete.types.js';

/** Read current relationship visibility; callers still own transactional write checks. */
export interface ExerciseAccessReader {
  getExerciseAccessContext(actor: TrainerAthleteActor): Promise<ExerciseAccessContext>;
}

export const EXERCISE_ACCESS_READER = Symbol('EXERCISE_ACCESS_READER');
