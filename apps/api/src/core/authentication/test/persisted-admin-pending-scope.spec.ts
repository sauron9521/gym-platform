import type { SessionRecord } from '@nestjs/authentication';
import { describe, expect, it } from 'vitest';
import {
  isPersistedAdminPendingRecord,
  permitsPersistedAdminSession,
  persistedAdminPendingMetadata,
  persistedAdminTotpMetadata,
} from '../policies/persisted-admin-session.policy.js';
import { persistedAdminPendingScope } from '../stores/persisted-admin-pending-scope.js';
import { readAdminMfaAssurance } from '../stores/admin-mfa-session-scope.js';

const epoch = 'f09d7567-626e-45d8-99f1-829ce4204fbd';
const otherEpoch = 'c09d7567-626e-45d8-99f1-829ce4204fbd';

describe('membership-v2 pending provenance contract', () => {
  it('distinguishes pending from verified and does not mutate inherited metadata', () => {
    const pending = persistedAdminPendingMetadata(epoch);
    expect(pending).toEqual({
      purpose: 'admin',
      adminMfaFlow: 'membership-v2',
      adminMembershipEpoch: epoch,
    });
    expect(persistedAdminTotpMetadata(epoch)).toEqual({ ...pending, adminMfaMethod: 'totp' });
    expect(isPersistedAdminPendingRecord({ mfa: 'pending', metadata: pending }, epoch)).toBe(true);
    expect(readAdminMfaAssurance({ mfa: 'pending', metadata: pending })).toBeNull();
    expect(
      readAdminMfaAssurance({ mfa: 'verified', metadata: persistedAdminTotpMetadata(epoch) }),
    ).toBeNull();
  });

  it.each([
    { purpose: 'web' },
    { adminMfaFlow: 'challenge-v1' },
    { adminMembershipEpoch: otherEpoch },
    { adminMembershipEpoch: undefined },
    { adminMembershipEpoch: null },
    { adminMfaMethod: 'totp' },
    { adminMfaMethod: 'recovery' },
    { adminRecoveryFence: 'fixture' },
    { adminRecoveryFence: null },
  ])('rejects pending provenance drift %j', (patch) => {
    expect(
      isPersistedAdminPendingRecord(
        { mfa: 'pending', metadata: { ...persistedAdminPendingMetadata(epoch), ...patch } },
        epoch,
      ),
    ).toBe(false);
  });

  it('cannot authorize a pending record through the verified session policy', () => {
    const now = Date.now();
    const pending: SessionRecord = {
      id: 'fixture',
      userId: 'owner',
      createdAt: new Date(now - 10),
      lastActiveAt: new Date(now - 10),
      expiresAt: new Date(now + 1000),
      mfa: 'pending',
      metadata: persistedAdminPendingMetadata(epoch),
    };
    expect(
      permitsPersistedAdminSession(
        pending,
        'owner',
        { staffRole: 'SUPER_ADMIN', sessionEpoch: epoch, authInvalidatedAt: null },
        ['admin.console.read'],
        now,
      ),
    ).toBe(false);
    expect(isPersistedAdminPendingRecord({ ...pending, mfa: 'verified' }, epoch)).toBe(false);
    expect(isPersistedAdminPendingRecord(pending, otherEpoch)).toBe(false);
  });

  it('requires exact owner, session and epoch in the database scope', () => {
    expect(persistedAdminPendingScope('session', 'owner', epoch)).toEqual({
      id: 'session',
      userId: 'owner',
      mfa: 'pending',
      AND: [
        { metadata: { path: ['purpose'], equals: 'admin' } },
        { metadata: { path: ['adminMfaFlow'], equals: 'membership-v2' } },
        { metadata: { path: ['adminMembershipEpoch'], equals: epoch } },
      ],
    });
    expect(() => persistedAdminPendingScope('', 'owner', epoch)).toThrow();
    expect(() => persistedAdminPendingScope('session', ' ', epoch)).toThrow();
    expect(() => persistedAdminPendingScope('session', 'owner', 'invalid')).toThrow();
    expect(() => persistedAdminPendingMetadata(epoch.toUpperCase())).toThrow();
    expect(
      isPersistedAdminPendingRecord(
        { mfa: 'pending', metadata: persistedAdminPendingMetadata(epoch) },
        '',
      ),
    ).toBe(false);
  });
});
