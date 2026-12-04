import type { Prisma } from '#prisma/client';

import {
  activeParticipantWhere,
  activeTrainerWhere,
} from './training-program-owner-read.policy.js';

/**
 * Participant-scoped, restricted reads include an eligible user's own athlete
 * history and program assignments from their trainer-side relationships.
 * Revoked trainers retain email-free records needed for audit and cleanup.
 */
export function assignmentParticipantWhere(
  actorId: string,
): Prisma.TrainingProgramAssignmentWhereInput {
  return {
    OR: [
      { athleteId: actorId, athlete: { is: activeParticipantWhere() } },
      {
        version: { program: { trainerId: actorId, trainer: { is: activeParticipantWhere() } } },
        trainerAthlete: { is: { trainerId: actorId } },
      },
    ],
  };
}

/**
 * Full read projections use these database predicates at query time (not only
 * a prior session/capability check) to avoid leaking contacts after revocation.
 * Own athlete history remains full, including ended assignments.
 */
export function assignmentFullReadWhere(
  actorId: string,
): Prisma.TrainingProgramAssignmentWhereInput {
  return {
    OR: [
      { athleteId: actorId, athlete: { is: activeParticipantWhere() } },
      {
        version: { program: { trainerId: actorId, trainer: { is: activeTrainerWhere() } } },
        trainerAthlete: { is: { trainerId: actorId, status: 'ACTIVE' } },
      },
    ],
  };
}
