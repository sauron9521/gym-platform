import type { AdminStaffRole, Prisma } from '#prisma/client';
import type { AdminPermission } from '#common/rbac/admin-permissions';

/** Current persisted authority snapshot; epoch is a revocation fence, not a credential. */
export type AdminMembershipSessionAuthority = {
  staffRole: AdminStaffRole;
  sessionEpoch: string;
  authInvalidatedAt: Date | null;
};

export type AdminMembershipPermissionComparison = {
  legacyOnly: AdminPermission[];
  membershipOnly: AdminPermission[];
};

/**
 * Current persisted staff facet only; never proof of an Admin session.
 * No legacy fallback. Missing, inactive, revoked or contested state denies.
 * Until the R4d cutover this contract is not an authorization authority.
 */
export interface AdminMembershipReader {
  readCurrentStaffRole(userId: string): Promise<AdminStaffRole | null>;
  readCurrentStaffRoleForWrite(
    tx: Prisma.TransactionClient,
    userId: string,
    lockMode?: 'skip-locked',
  ): Promise<AdminStaffRole | null>;
  /** Staff-facet permission checks only; callers must prove Admin session/assurance separately. */
  hasCurrentPermissions(userId: string, required: readonly AdminPermission[]): Promise<boolean>;
  hasCurrentPermissionsForWrite(
    tx: Prisma.TransactionClient,
    userId: string,
    required: readonly AdminPermission[],
    lockMode?: 'skip-locked',
  ): Promise<boolean>;
  /** Lock the active owner and membership before authorizing an exact Admin session. */
  readSessionAuthorityForWrite(
    tx: Prisma.TransactionClient,
    userId: string,
    lockMode?: 'skip-locked',
  ): Promise<AdminMembershipSessionAuthority | null>;
  /** Diagnostic comparison only. Never union the two permission sets. */
  compareLegacyPermissions(userId: string): Promise<AdminMembershipPermissionComparison>;
}
export const ADMIN_MEMBERSHIP_READER = Symbol('ADMIN_MEMBERSHIP_READER');
