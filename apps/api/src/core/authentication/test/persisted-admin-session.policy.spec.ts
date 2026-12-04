import type { SessionRecord } from '@nestjs/authentication';
import { describe, expect, it } from 'vitest';
import type { AdminMembershipSessionAuthority } from '#core/accounts/public-api';
import {
  permitsPersistedAdminSession,
  persistedAdminTotpMetadata,
} from '../policies/persisted-admin-session.policy.js';

const now = Date.parse('2026-12-04T05:00:00Z');
const epoch = 'f09d7567-626e-45d8-99f1-829ce4204fbd';
const authority: AdminMembershipSessionAuthority = {
  staffRole: 'SUPER_ADMIN',
  sessionEpoch: epoch,
  authInvalidatedAt: null,
};
const session: SessionRecord = {
  id: 'exact-session',
  userId: 'operator',
  createdAt: new Date(now - 1000),
  lastActiveAt: new Date(now - 500),
  expiresAt: new Date(now + 1000),
  mfa: 'verified',
  metadata: persistedAdminTotpMetadata(epoch),
};
const required = ['admin.console.read', 'admin.roles.assign'];
describe('Persisted Admin session migration fence', () => {
  it('requires the exact owner, TOTP flow, epoch and all current permissions', () => {
    expect(permitsPersistedAdminSession(session, 'operator', authority, required, now)).toBe(true);
    expect(permitsPersistedAdminSession(session, 'other', authority, required, now)).toBe(false);
    expect(permitsPersistedAdminSession(session, 'operator', null, required, now)).toBe(false);
    expect(
      permitsPersistedAdminSession(
        session,
        'operator',
        { ...authority, staffRole: 'ADMIN' },
        required,
        now,
      ),
    ).toBe(false);
    expect(permitsPersistedAdminSession(session, 'operator', authority, [], now)).toBe(false);
    expect(
      permitsPersistedAdminSession(
        session,
        'operator',
        { ...authority, sessionEpoch: 'c09d7567-626e-45d8-99f1-829ce4204fbd' },
        required,
        now,
      ),
    ).toBe(false);
  });
  it.each(
    [
      { metadata: { purpose: 'admin' }, mfa: undefined },
      { metadata: { purpose: 'admin', adminMfaFlow: 'challenge-v1', adminMfaMethod: 'totp' } },
      { metadata: { ...session.metadata, purpose: 'ordinary' } },
      { metadata: { ...session.metadata, adminMfaMethod: 'recovery' } },
      { metadata: { ...session.metadata, adminRecoveryFence: new Date(now).toISOString() } },
      { metadata: { ...session.metadata, adminMembershipEpoch: undefined } },
      { metadata: { ...session.metadata, adminMembershipEpoch: {} } },
      { mfa: 'pending' },
      { mfa: undefined },
    ].map((patch) => ({ patch })),
  )('denies old, ordinary, pending, recovery and malformed records %j', ({ patch }) => {
    expect(
      permitsPersistedAdminSession(
        { ...session, ...patch } as SessionRecord,
        'operator',
        authority,
        required,
        now,
      ),
    ).toBe(false);
  });
  it('denies invalid dates, revoked credential epoch, absolute and idle expiry', () => {
    for (const patch of [
      { expiresAt: new Date(now) },
      { createdAt: new Date(now - 8 * 60 * 60 * 1000) },
      { createdAt: new Date(now - 20 * 60 * 1000), lastActiveAt: new Date(now - 15 * 60 * 1000) },
      { lastActiveAt: new Date(now + 1) },
      { createdAt: new Date(NaN) },
    ])
      expect(
        permitsPersistedAdminSession(
          { ...session, ...patch },
          'operator',
          authority,
          required,
          now,
        ),
      ).toBe(false);
    expect(
      permitsPersistedAdminSession(
        session,
        'operator',
        { ...authority, authInvalidatedAt: session.createdAt },
        required,
        now,
      ),
    ).toBe(false);
    expect(permitsPersistedAdminSession(session, 'operator', authority, required, NaN)).toBe(false);
    expect(() => persistedAdminTotpMetadata('invalid')).toThrow();
  });
});
