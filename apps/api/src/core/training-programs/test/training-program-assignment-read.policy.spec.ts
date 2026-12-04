import { describe, expect, it } from 'vitest';
import {
  assignmentFullReadWhere,
  assignmentParticipantWhere,
} from '../policies/training-program-assignment-read.policy.js';

import {
  activeParticipantWhere,
  activeTrainerWhere,
  trainerOwnedProgramWhere,
} from '../policies/training-program-owner-read.policy.js';

describe('training program assignment read policy', () => {
  it('creates independent nested eligibility fragments for each query', () => {
    const participant = activeParticipantWhere();
    const trainer = activeTrainerWhere();
    expect(activeParticipantWhere()).toEqual(participant);
    expect(activeParticipantWhere().role).not.toBe(participant.role);
    expect(activeTrainerWhere()).toEqual(trainer);
    expect(activeTrainerWhere().role).not.toBe(trainer.role);
    expect(activeTrainerWhere().OR).not.toBe(trainer.OR);
    expect(activeTrainerWhere().OR[0]).not.toBe(trainer.OR[0]);
    expect(trainerOwnedProgramWhere('trainer-1')).toEqual({
      trainerId: 'trainer-1',
      trainer: { is: trainer },
    });
  });

  it('preserves both role-independent participant sides after trainer revocation', () => {
    expect(assignmentParticipantWhere('dual-1')).toEqual({
      OR: [
        {
          athleteId: 'dual-1',
          athlete: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
        },
        {
          version: {
            program: {
              trainerId: 'dual-1',
              trainer: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
            },
          },
          trainerAthlete: { is: { trainerId: 'dual-1' } },
        },
      ],
    });
  });

  it('returns full athlete history but gates trainer details by approval and ACTIVE relationship', () => {
    expect(assignmentFullReadWhere('dual-1')).toEqual({
      OR: [
        {
          athleteId: 'dual-1',
          athlete: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
        },
        {
          version: {
            program: {
              trainerId: 'dual-1',
              trainer: {
                is: {
                  deletedAt: null,
                  status: 'ACTIVE',
                  role: { not: 'ADMIN' },
                  OR: [
                    { trainerProfile: { is: { isActive: true } } },
                    { role: 'TRAINER', trainerProfile: { is: null } },
                  ],
                },
              },
            },
          },
          trainerAthlete: { is: { trainerId: 'dual-1', status: 'ACTIVE' } },
        },
      ],
    });
  });
});
