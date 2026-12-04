import type { SessionRecord } from '@nestjs/authentication';
import { ADMIN_SESSION_PURPOSE } from '#common/auth/admin-session-purpose.guard';
import { isAdminSessionExpired } from '#common/auth/admin-session-lifetime.policy';
import { hasPersistedAdminPermissions } from '#common/rbac/admin-permissions';
import type { AdminMembershipSessionAuthority } from '#core/accounts/public-api';

// Preserve purpose=admin so even the adjacent ordinary provider rejects
// renamed Admin cookies. Distinct flow prevents legacy MFA readers from
// accepting the new record, including verified TOTP rows.
export const PERSISTED_ADMIN_MFA_FLOW = 'membership-v2';
const epochPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Future issuance must construct this from current locked storage and proof,
 * never from inherited/caller-supplied metadata. Not wired to issuance yet.
 */
export function persistedAdminTotpMetadata(sessionEpoch: string) {
  if (!epochPattern.test(sessionEpoch)) throw new Error('Invalid membership session epoch');
  return {
    purpose: ADMIN_SESSION_PURPOSE,
    adminMfaFlow: PERSISTED_ADMIN_MFA_FLOW,
    adminMfaMethod: 'totp',
    adminMembershipEpoch: sessionEpoch,
  };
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
