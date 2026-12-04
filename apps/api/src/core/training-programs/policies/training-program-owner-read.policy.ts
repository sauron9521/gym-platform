import type { Prisma } from '#prisma/client';

/** Fresh ordinary participant query fragment; not a session or staff grant. */
export function activeParticipantWhere() {
  return {
    deletedAt: null,
    status: 'ACTIVE' as const,
    role: { not: 'ADMIN' as const },
  };
}

export function activeTrainerWhere() {
  return {
    ...activeParticipantWhere(),
    OR: [
      { trainerProfile: { is: { isActive: true } } },
      { role: 'TRAINER' as const, trainerProfile: { is: null } },
    ],
  };
}

/** Apply current ownership and Trainer capability in the same database read. */
export function trainerOwnedProgramWhere(trainerId: string): Prisma.TrainingProgramWhereInput {
  return { trainerId, trainer: { is: activeTrainerWhere() } };
}
