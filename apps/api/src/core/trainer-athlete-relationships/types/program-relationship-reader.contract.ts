import type { TrainerAthleteRelationshipStatus } from '#prisma/client';

import type { TrainerAthleteActor } from './trainer-athlete.types.js';

/** Relationship identity and state for program assignment checks; no write operations. */
export interface ProgramRelationshipReader {
  findOne(
    id: string,
    actor: TrainerAthleteActor,
  ): Promise<{
    id: string;
    trainerId: string;
    athleteId: string;
    status: TrainerAthleteRelationshipStatus;
  }>;
}

export const PROGRAM_RELATIONSHIP_READER = Symbol('PROGRAM_RELATIONSHIP_READER');
