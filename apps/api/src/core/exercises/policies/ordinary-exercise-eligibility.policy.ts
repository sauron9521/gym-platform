/**
 * Current ordinary exercise owner eligibility for query composition.
 * Preserve legacy ADMIN exclusion until the coordinated identity cutover.
 * These fragments are not authentication, staff authority or lock checks.
 */
export function ordinaryExerciseOwnerWhere() {
  return {
    deletedAt: null,
    status: 'ACTIVE' as const,
    role: { not: 'ADMIN' as const },
  };
}

/** Current Trainer approval, including the existing profile-less fallback. */
export function ordinaryExerciseTrainerWhere() {
  return {
    ...ordinaryExerciseOwnerWhere(),
    OR: [
      { trainerProfile: { is: { isActive: true } } },
      { role: 'TRAINER' as const, trainerProfile: { is: null } },
    ],
  };
}
