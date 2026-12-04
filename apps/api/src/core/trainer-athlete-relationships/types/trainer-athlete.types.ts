import type { Prisma, Role, TrainerAthleteRelationshipStatus } from '#prisma/client';

export type TrainerAthleteActor = {
  id: string;
  role: Role;
};

export type CreateTrainerAthleteInput = {
  userId: string;
};

export type TrainerAthleteListQuery = {
  page: number;
  limit: number;
  status?: TrainerAthleteRelationshipStatus;
  scope?: 'trainer';
};

export type TerminateTrainerAthleteInput = {
  reason?: string | null;
};

export type FindManyTrainerAthletesParams = {
  where: Prisma.TrainerAthleteRelationshipWhereInput;
  skip: number;
  take: number;
  orderBy?: Prisma.TrainerAthleteRelationshipOrderByWithRelationInput[];
};
