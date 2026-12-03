import type { AdminStaffRole, Role } from '#prisma/client';
import {
  ADMIN_PERMISSIONS,
  hasAdminPermission,
  type AdminPermission,
} from '#common/rbac/admin-permissions';

export type StaffMembershipSnapshot = {
  legacyRole: Role;
  staffRole: AdminStaffRole | null;
};

// Shadow proposal preserves existing console/elevated permission behavior.
// Explicitly enumerate current permissions so a new registry entry does not
// silently expand the persisted SUPER_ADMIN role. No moderator scope yet.
const SUPER_ADMIN_SHADOW: ReadonlySet<AdminPermission> = new Set([
  'admin.console.read',
  'admin.metrics.read',
  'admin.exercises.manage',
  'admin.categories.manage',
  'admin.accounts.read',
  'admin.accounts.manage',
  'admin.roles.assign',
  'admin.audit.read',
]);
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
    const persisted =
      snapshot?.staffRole === 'SUPER_ADMIN'
        ? SUPER_ADMIN_SHADOW.has(permission)
        : snapshot?.staffRole === 'ADMIN' && permission === 'admin.console.read';
    if (legacy && !persisted) legacyOnly.push(permission);
    if (persisted && !legacy) membershipOnly.push(permission);
  }
  return { legacyOnly, membershipOnly };
}
