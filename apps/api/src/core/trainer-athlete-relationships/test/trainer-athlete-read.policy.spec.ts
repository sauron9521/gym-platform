import { describe, expect, it } from 'vitest';

import {
  fullRelationshipReadWhere,
  participantRelationshipReadWhere,
  trainerRelationshipReadWhere,
} from '../policies/trainer-athlete-read.policy.js';

describe('trainer-athlete read policy', () => {
  it('creates fresh nested trainer filters for independent queries', () => {
    const first = trainerRelationshipReadWhere('actor-1', true);
    const second = trainerRelationshipReadWhere('actor-1', true);
    expect(first).toEqual(second);
    const firstTrainer = first.trainer;
    const secondTrainer = second.trainer;
    if (!firstTrainer || !secondTrainer || !('is' in firstTrainer) || !('is' in secondTrainer)) {
      throw new Error('Expected trainer relation filters');
    }
    expect(firstTrainer.is).not.toBe(secondTrainer.is);
    expect(firstTrainer.is?.role).not.toBe(secondTrainer.is?.role);
    expect(firstTrainer.is?.OR).not.toBe(secondTrainer.is?.OR);
  });

  it('requires active accounts on both participant branches, including restricted history', () => {
    const active = { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } };
    expect(participantRelationshipReadWhere('actor-1')).toEqual({
      OR: [
        { trainerId: 'actor-1', trainer: { is: active } },
        { athleteId: 'actor-1', athlete: { is: active } },
      ],
    });
    expect(trainerRelationshipReadWhere('actor-1')).toEqual({
      trainerId: 'actor-1',
      trainer: { is: active },
    });
    expect(trainerRelationshipReadWhere('actor-1', true)).toEqual({
      trainerId: 'actor-1',
      trainer: {
        is: {
          ...active,
          OR: [
            { trainerProfile: { is: { isActive: true } } },
            { role: 'TRAINER', trainerProfile: { is: null } },
          ],
        },
      },
    });
  });

  it('allows full own-athlete details without historical status restrictions', () => {
    expect(fullRelationshipReadWhere('actor-1', false)).toEqual({
      OR: [
        {
          athleteId: 'actor-1',
          athlete: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
        },
      ],
    });
  });

  it('adds only live, non-admin, non-deleted trainer access for OPEN relationships', () => {
    expect(fullRelationshipReadWhere('actor-1', true)).toEqual({
      OR: [
        {
          athleteId: 'actor-1',
          athlete: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
        },
        {
          trainerId: 'actor-1',
          status: { in: ['ACTIVE', 'PENDING'] },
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
      ],
    });
  });
});
