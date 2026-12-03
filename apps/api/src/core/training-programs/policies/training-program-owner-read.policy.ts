import type { Prisma } from '#prisma/client';

export const activeParticipant = {
  deletedAt: null,
  status: 'ACTIVE',
  role: { not: 'ADMIN' },
} satisfies Prisma.UserWhereInput;

export const activeTrainer = {
  ...activeParticipant,
  OR: [
    { trainerProfile: { is: { isActive: true } } },
    { role: 'TRAINER' as const, trainerProfile: { is: null } },
  ],
};

/** Apply current ownership and Trainer capability in the same database read. */
export function trainerOwnedProgramWhere(trainerId: string): Prisma.TrainingProgramWhereInput {
  return { trainerId, trainer: { is: activeTrainer } };
}
