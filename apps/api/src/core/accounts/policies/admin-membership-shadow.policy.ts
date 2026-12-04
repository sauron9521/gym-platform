import type { AdminStaffRole, Role } from '#prisma/client';
import {
  ADMIN_PERMISSIONS,
  hasAdminPermission,
  hasPersistedAdminPermission,
  type AdminPermission,
} from '#common/rbac/admin-permissions';

export type StaffMembershipSnapshot = {
  legacyRole: Role;
  staffRole: AdminStaffRole | null;
};

export function compareAdminPermissionModels(
  snapshot: StaffMembershipSnapshot | null,
  userId: string,
  operators: ReadonlySet<string>,
) {
  const legacyOnly: AdminPermission[] = [];
  const membershipOnly: AdminPermission[] = [];
  for (const permission of ADMIN_PERMISSIONS) {
    const legacy =
      snapshot !== null && hasAdminPermission(snapshot.legacyRole, permission, userId, operators);
    const persisted = hasPersistedAdminPermission(snapshot?.staffRole, permission);
    if (legacy && !persisted) legacyOnly.push(permission);
    if (persisted && !legacy) membershipOnly.push(permission);
  }
  return { legacyOnly, membershipOnly };
}
