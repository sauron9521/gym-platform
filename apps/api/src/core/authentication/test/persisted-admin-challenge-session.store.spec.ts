import type { SessionRecord } from '@nestjs/authentication';
import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '#prisma/client';
import type { AdminMembershipSessionAuthority } from '#core/accounts/public-api';
import {
  persistedAdminPendingMetadata,
  persistedAdminTotpMetadata,
} from '../policies/persisted-admin-session.policy.js';
import { PersistedAdminChallengeSessionStore } from '../stores/persisted-admin-challenge-session.store.js';
import { persistedAdminPendingScope } from '../stores/persisted-admin-pending-scope.js';

const epoch = 'f09d7567-626e-45d8-99f1-829ce4204fbd';
const authority: AdminMembershipSessionAuthority = {
  staffRole: 'SUPER_ADMIN',
  sessionEpoch: epoch,
  authInvalidatedAt: null,
};

function setup(current = authority) {
  const now = Date.now();
  const pending: SessionRecord = {
    id: 'pending',
    userId: 'owner',
    createdAt: new Date(now - 1000),
    lastActiveAt: new Date(now - 500),
    expiresAt: new Date(now + 60_000),
    mfa: 'pending',
    metadata: persistedAdminPendingMetadata(epoch),
  };
  const replacement: SessionRecord = {
    ...pending,
    id: 'replacement',
    expiresAt: new Date(now + 24 * 60 * 60 * 1000),
    mfa: 'verified',
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: pending.id }]),
    session: {
      create: vi.fn().mockResolvedValue({}),
      findFirst: vi.fn().mockResolvedValue(pending),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const store = new PersistedAdminChallengeSessionStore(
    tx as unknown as Prisma.TransactionClient,
    pending.userId,
    current,
  );
  return { store, tx, pending, replacement };
}

describe('PersistedAdminChallengeSessionStore', () => {
  it('writes only canonical pending metadata and caps expiry without extending it', async () => {
    const { store, tx, pending } = setup();
    const record = await store.createPending({
      ...pending,
      expiresAt: new Date(pending.createdAt.getTime() + 600_000),
      metadata: { purpose: 'ordinary', adminMfaMethod: 'recovery' },
    });
    expect(record.metadata).toEqual(persistedAdminPendingMetadata(epoch));
    expect(record.expiresAt.getTime() - record.createdAt.getTime()).toBe(300_000);
    expect(tx.session.create).toHaveBeenCalledWith({ data: record });
    expect((await store.createPending(pending)).expiresAt).toEqual(pending.expiresAt);
  });

  it('rejects wrong owner, wrong state, expired and non-console membership before writing', async () => {
    const { store, tx, pending } = setup();
    for (const patch of [
      { userId: 'other' },
      { mfa: 'verified' as const },
      { expiresAt: new Date(0) },
    ]) {
      await expect(store.createPending({ ...pending, ...patch })).rejects.toThrow();
    }
    expect(tx.session.create).not.toHaveBeenCalled();
    const moderator = setup({ ...authority, staffRole: 'MODERATOR' });
    await expect(moderator.store.createPending(moderator.pending)).rejects.toThrow();
    expect(moderator.tx.session.create).not.toHaveBeenCalled();
  });

  it('locks and consumes exactly the pending row before writing canonical TOTP metadata', async () => {
    const { store, tx, pending, replacement } = setup();
    const result = await store.rotateAfterTotp(pending.id, {
      ...replacement,
      metadata: { adminRecoveryFence: 'untrusted' },
    });
    const scope = persistedAdminPendingScope(pending.id, pending.userId, epoch);
    expect(tx.session.findFirst).toHaveBeenCalledWith({
      where: scope,
      select: expect.any(Object),
    });
    expect(tx.session.deleteMany).toHaveBeenCalledWith({ where: scope });
    expect(result).toMatchObject({
      id: replacement.id,
      createdAt: pending.createdAt,
      metadata: persistedAdminTotpMetadata(epoch),
    });
    expect(result?.expiresAt.getTime()).toBe(pending.createdAt.getTime() + 28_800_000);
    expect(tx.session.create).toHaveBeenCalledWith({ data: result });
    expect(tx.session.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      tx.session.create.mock.invocationCallOrder[0]!,
    );
  });

  it('does not rotate missing, stale, fenced or malformed pending records', async () => {
    const { store, tx, pending, replacement } = setup();
    tx.$queryRaw.mockResolvedValueOnce([]);
    expect(await store.rotateAfterTotp(pending.id, replacement)).toBeNull();
    for (const row of [
      null,
      { ...pending, expiresAt: new Date(0) },
      { ...pending, metadata: { ...pending.metadata, adminMfaMethod: 'recovery' } },
      {
        ...pending,
        metadata: persistedAdminPendingMetadata('c09d7567-626e-45d8-99f1-829ce4204fbd'),
      },
    ]) {
      tx.session.findFirst.mockResolvedValueOnce(row);
      expect(await store.rotateAfterTotp(pending.id, replacement)).toBeNull();
    }
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
    expect(tx.session.create).not.toHaveBeenCalled();
    const fenced = setup({ ...authority, authInvalidatedAt: new Date() });
    expect(
      await fenced.store.rotateAfterTotp(fenced.pending.id, fenced.replacement),
    ).toBeNull();
    expect(fenced.tx.session.create).not.toHaveBeenCalled();
  });

  it('rejects invalid replacement and never inserts after failed consumption', async () => {
    const { store, tx, pending, replacement } = setup();
    for (const patch of [
      { id: pending.id },
      { userId: 'other' },
      { mfa: 'pending' as const },
      { createdAt: new Date(pending.createdAt.getTime() + 1) },
    ]) {
      await expect(
        store.rotateAfterTotp(pending.id, { ...replacement, ...patch }),
      ).rejects.toThrow();
    }
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
    tx.session.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(store.rotateAfterTotp(pending.id, replacement)).rejects.toThrow(
      'Persisted Admin pending consumption failed',
    );
    expect(tx.session.create).not.toHaveBeenCalled();
  });
});
