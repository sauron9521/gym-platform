import type { SessionRecord } from '@nestjs/authentication';
import { ADMIN_SESSION_PURPOSE } from '#common/auth/admin-session-purpose.guard';
import {
  ADMIN_MFA_PENDING_TTL_MS,
  isAdminSessionExpired,
} from '#common/auth/admin-session-lifetime.policy';
import { hasPersistedAdminPermissions } from '#common/rbac/admin-permissions';
import type { AdminMembershipSessionAuthority } from '#core/accounts/public-api';

// Preserve purpose=admin so even the adjacent ordinary provider rejects
// renamed Admin cookies. Distinct flow prevents legacy MFA readers from
// accepting the new record, including verified TOTP rows.
export const PERSISTED_ADMIN_MFA_FLOW = 'membership-v2';
const epochPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Data contract only: the epoch must come from locked membership storage. */
export function persistedAdminPendingMetadata(sessionEpoch: string) {
  if (typeof sessionEpoch !== 'string' || !epochPattern.test(sessionEpoch)) {
    throw new Error('Invalid membership session epoch');
  }
  return {
    purpose: ADMIN_SESSION_PURPOSE,
    adminMfaFlow: PERSISTED_ADMIN_MFA_FLOW,
    adminMembershipEpoch: sessionEpoch,
  };
}

/** Future proof path only; never copy inherited or caller-supplied metadata. */
export function persistedAdminTotpMetadata(sessionEpoch: string) {
  return {
    ...persistedAdminPendingMetadata(sessionEpoch),
    adminMfaMethod: 'totp',
  };
}

/** Classifies stored provenance only. Does not authenticate or authorize. */
export function isPersistedAdminPendingRecord(
  record: Pick<SessionRecord, 'mfa' | 'metadata'>,
  expectedEpoch: string,
): boolean {
  const metadata = record.metadata;
  return (
    typeof expectedEpoch === 'string' &&
    epochPattern.test(expectedEpoch) &&
    record.mfa === 'pending' &&
    metadata?.purpose === ADMIN_SESSION_PURPOSE &&
    metadata.adminMfaFlow === PERSISTED_ADMIN_MFA_FLOW &&
    metadata.adminMembershipEpoch === expectedEpoch &&
    metadata.adminMfaMethod === undefined &&
    metadata.adminRecoveryFence === undefined
  );
}

/** Eligibility for attempting TOTP proof only, never a verified Admin grant.
 * The caller must resolve the exact Admin cookie, hold current owner/membership
 * and session locks, check the confirmed factor, and verify fresh TOTP.
 */
export function permitsPersistedAdminPendingChallenge(
  session: SessionRecord,
  principal: { userId: string; sessionId: string },
  authority: AdminMembershipSessionAuthority | null,
  now: number,
): boolean {
  if (
    !authority ||
    !principal.userId ||
    !principal.sessionId ||
    session.userId !== principal.userId ||
    session.id !== principal.sessionId ||
    !isPersistedAdminPendingRecord(session, authority.sessionEpoch) ||
    !hasPersistedAdminPermissions(authority.staffRole, ['admin.console.read'])
  ) {
    return false;
  }

  const created = session.createdAt.getTime();
  const touched = session.lastActiveAt.getTime();
  const expires = session.expiresAt.getTime();
  const fence = authority.authInvalidatedAt;
  return (
    Number.isFinite(now) &&
    Number.isFinite(created) &&
    Number.isFinite(touched) &&
    Number.isFinite(expires) &&
    created <= touched &&
    touched <= now &&
    now < created + ADMIN_MFA_PENDING_TTL_MS &&
    (fence === null || (fence instanceof Date && created > fence.getTime())) &&
    !isAdminSessionExpired(session, now)
  );
}

/** No password-only, pending, recovery, v1 or malformed session can be a
 * persisted-Admin principal. The caller must establish exact cookie provenance.
 */
export function permitsPersistedAdminSession(
  session: SessionRecord,
  userId: string,
  authority: AdminMembershipSessionAuthority | null,
  required: unknown,
  now: number,
): boolean {
  const metadata = session.metadata;
  const created = session.createdAt.getTime();
  const touched = session.lastActiveAt.getTime();
  const expires = session.expiresAt.getTime();
  const fence = authority?.authInvalidatedAt;
  return Boolean(
    authority &&
    userId.length > 0 &&
    session.userId === userId &&
    metadata?.purpose === ADMIN_SESSION_PURPOSE &&
    metadata.adminMfaFlow === PERSISTED_ADMIN_MFA_FLOW &&
    session.mfa === 'verified' &&
    metadata.adminMfaMethod === 'totp' &&
    metadata.adminRecoveryFence === undefined &&
    typeof metadata.adminMembershipEpoch === 'string' &&
    epochPattern.test(metadata.adminMembershipEpoch) &&
    metadata.adminMembershipEpoch === authority.sessionEpoch &&
    Number.isFinite(now) &&
    Number.isFinite(created) &&
    Number.isFinite(touched) &&
    Number.isFinite(expires) &&
    created <= touched &&
    touched <= now &&
    (fence === null || (fence instanceof Date && created > fence.getTime())) &&
    !isAdminSessionExpired(session, now) &&
    hasPersistedAdminPermissions(authority.staffRole, required),
  );
}
