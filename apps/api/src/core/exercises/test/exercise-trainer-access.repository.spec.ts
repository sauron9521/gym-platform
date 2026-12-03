import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountCapabilitiesReader } from '#core/accounts/public-api';
import { PrismaService } from '#infra/database/index';
import { ExerciseTrainerAccessRepository } from '../repositories/exercise-trainer-access.repository.js';

describe('ExerciseTrainerAccessRepository lock ordering', () => {
  const order: string[] = [];
  const tx = {
    $queryRaw: vi.fn(),
    exercise: { findFirst: vi.fn() },
    user: { findUnique: vi.fn() },
    exerciseTrainerAccess: { upsert: vi.fn(), updateMany: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(),
    exercise: { findFirst: vi.fn() },
    exerciseTrainerAccess: { findMany: vi.fn() },
  };
  const capabilities = { getAccountCapabilitiesForWrite: vi.fn() };
  const repository = new ExerciseTrainerAccessRepository(
    prisma as unknown as PrismaService,
    capabilities as unknown as AccountCapabilitiesReader,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    order.length = 0;
    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    tx.$queryRaw.mockImplementation(async (parts: TemplateStringsArray) => {
      const sql = parts.join('?');
      if (sql.includes('FROM trainer_athletes')) {
        order.push('relationship');
        return [{ id: 'relationship-1' }];
      }
      if (sql.includes('FROM exercises')) {
        order.push('exercise');
        return [{ id: 'exercise-1', visibility: 'SELECTED_TRAINERS' }];
      }
      if (sql.includes('FROM "trainer_profiles"')) {
        order.push('profile');
        return [];
      }
      if (sql.includes('FROM "users"') && sql.includes('FOR UPDATE SKIP LOCKED')) {
        order.push('recipient');
        return [{ id: 'trainer-1' }];
      }
      if (sql.includes('FROM "users"')) {
        order.push('owner');
        expect(sql).toContain('FOR SHARE SKIP LOCKED');
        expect(sql).toContain('"status" = \'ACTIVE\'');
        return [{ id: 'athlete-1' }];
      }
      throw new Error('Unexpected lock query');
    });
    tx.user.findUnique.mockResolvedValue({ trainerProfile: null });
    capabilities.getAccountCapabilitiesForWrite.mockImplementation(async () => {
      order.push('capability');
      return { athlete: true, trainer: true, admin: false };
    });
    tx.exerciseTrainerAccess.upsert.mockImplementation(async () => {
      order.push('grant');
      return {
        id: 'grant-1',
        exerciseId: 'exercise-1',
        trainerId: 'trainer-1',
        grantedAt: new Date(),
        revokedAt: null,
      };
    });
  });

  it('locks relationship before exercise and grant write', async () => {
    const result = await repository.grant('exercise-1', 'athlete-1', 'trainer-1');
    expect(result.status).toBe('GRANTED');
    expect(order).toEqual([
      'relationship',
      'exercise',
      'owner',
      'recipient',
      'profile',
      'capability',
      'grant',
    ]);
    expect(tx.exercise.findFirst).not.toHaveBeenCalled();
    expect(capabilities.getAccountCapabilitiesForWrite).toHaveBeenCalledWith(tx, 'trainer-1');
  });

  it('rejects a revoked recipient or a skipped existing profile before writing', async () => {
    tx.user.findUnique.mockResolvedValue({
      role: 'TRAINER',
      trainerProfile: { id: 'profile-1', isActive: true },
    });
    await expect(repository.grant('exercise-1', 'athlete-1', 'trainer-1')).resolves.toEqual({
      status: 'NO_ACTIVE_RELATIONSHIP',
    });
    expect(tx.exerciseTrainerAccess.upsert).not.toHaveBeenCalled();
    expect(capabilities.getAccountCapabilitiesForWrite).not.toHaveBeenCalled();
    tx.user.findUnique.mockResolvedValue({ trainerProfile: null });
    capabilities.getAccountCapabilitiesForWrite.mockResolvedValue({
      athlete: true,
      trainer: false,
      admin: false,
    });
    await expect(repository.grant('exercise-1', 'athlete-1', 'trainer-1')).resolves.toEqual({
      status: 'NO_ACTIVE_RELATIONSHIP',
    });
    expect(tx.exerciseTrainerAccess.upsert).not.toHaveBeenCalled();
  });

  it('does not lock or write an exercise when the relationship is inactive', async () => {
    tx.$queryRaw.mockImplementationOnce(async () => {
      order.push('relationship');
      return [];
    });
    tx.exercise.findFirst.mockResolvedValue({
      id: 'exercise-1',
      visibility: 'SELECTED_TRAINERS',
    });

    await expect(repository.grant('exercise-1', 'athlete-1', 'trainer-1')).resolves.toEqual({
      status: 'NO_ACTIVE_RELATIONSHIP',
    });
    expect(order).toEqual(['relationship']);
    expect(tx.exerciseTrainerAccess.upsert).not.toHaveBeenCalled();
  });

  it('preserves not-found response for an inaccessible exercise', async () => {
    tx.$queryRaw.mockResolvedValueOnce([]);
    tx.exercise.findFirst.mockResolvedValue(null);

    await expect(repository.grant('exercise-1', 'athlete-1', 'trainer-1')).resolves.toEqual({
      status: 'NOT_FOUND',
    });
    expect(tx.exerciseTrainerAccess.upsert).not.toHaveBeenCalled();
  });

  it('preserves private-exercise response without an active relationship', async () => {
    tx.$queryRaw.mockResolvedValueOnce([]);
    tx.exercise.findFirst.mockResolvedValue({
      id: 'exercise-1',
      visibility: 'PRIVATE',
    });

    await expect(repository.grant('exercise-1', 'athlete-1', 'trainer-1')).resolves.toEqual({
      status: 'PRIVATE',
    });
    expect(tx.exerciseTrainerAccess.upsert).not.toHaveBeenCalled();
  });

  it('denies a grant if the active owner cannot be locked without waiting', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: 'relationship-1' }])
      .mockResolvedValueOnce([{ id: 'exercise-1', visibility: 'SELECTED_TRAINERS' }])
      .mockResolvedValueOnce([]);
    await expect(repository.grant('exercise-1', 'athlete-1', 'trainer-1')).resolves.toEqual({
      status: 'NOT_FOUND',
    });
    expect(tx.exerciseTrainerAccess.upsert).not.toHaveBeenCalled();
  });

  it('denies revocation without the active owner lock', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'exercise-1' }]).mockResolvedValueOnce([]);
    await expect(repository.revoke('exercise-1', 'athlete-1', 'trainer-1')).resolves.toBe(false);
    expect(tx.exerciseTrainerAccess.updateMany).not.toHaveBeenCalled();
  });

  it('repeats active owner and exercise scope in the final list query', async () => {
    prisma.exercise.findFirst.mockResolvedValue({ id: 'exercise-1' });
    prisma.exerciseTrainerAccess.findMany.mockResolvedValue([]);
    await expect(repository.list('exercise-1', 'athlete-1')).resolves.toEqual([]);
    const expected = {
      id: 'exercise-1',
      source: 'ATHLETE_CUSTOM',
      createdById: 'athlete-1',
      isArchived: false,
      createdBy: { is: { deletedAt: null, status: 'ACTIVE', role: { not: 'ADMIN' } } },
    };
    expect(prisma.exercise.findFirst).toHaveBeenCalledWith({
      where: expected,
      select: { id: true },
    });
    expect(prisma.exerciseTrainerAccess.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ exercise: { is: expected } }),
      }),
    );
  });
});
