import type { Role } from '#prisma/client';

/**
 * Server-side permission registry for future Admin controllers.
 * Explicit deny by default; adding an enum value must not silently grant access.
 */
export const ADMIN_PERMISSIONS = [
  'admin.console.read',
  'admin.metrics.read',
  'admin.exercises.manage',
  'admin.categories.manage',
  'admin.accounts.read',
  'admin.accounts.manage',
  'admin.roles.assign',
  'admin.audit.read',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const ADMIN_ALLOWED: ReadonlySet<AdminPermission> = new Set(['admin.console.read']);

/**
 * The present ADMIN role can read the administrative shell only.
 * Future elevated roles and granular grants require an explicit Prisma
 * migration, authorization design, and separately audited endpoints.
 */
const NO_SUPER_ADMINS: ReadonlySet<string> = new Set();

export function hasAdminPermission(
  role: Role,
  permission: AdminPermission,
  principalId?: string,
  operatorSuperAdmins: ReadonlySet<string> = NO_SUPER_ADMINS,
): boolean {
  if (role !== 'ADMIN' || !ADMIN_PERMISSIONS.includes(permission)) return false;
  if (ADMIN_ALLOWED.has(permission)) return true;

  // Role comes from the authenticated server principal, never a caller input.
  return typeof principalId === 'string' && operatorSuperAdmins.has(principalId.toLowerCase());
}

// Persisted membership authority: an explicit compatibility map, not a
// wildcard over ADMIN_PERMISSIONS. A new registry entry grants nothing here.
// MODERATOR remains deny-by-default until a scoped permission review.
const PERSISTED_SUPER_ADMIN_ALLOWED: ReadonlySet<AdminPermission> = new Set([
  'admin.console.read',
  'admin.metrics.read',
  'admin.exercises.manage',
  'admin.categories.manage',
  'admin.accounts.read',
  'admin.accounts.manage',
  'admin.roles.assign',
  'admin.audit.read',
]);

function isAdminPermission(value: unknown): value is AdminPermission {
  return typeof value === 'string' && ADMIN_PERMISSIONS.some((permission) => permission === value);
}

/** Copy and validate before an async boundary; sparse arrays also deny. */
export function parseAdminPermissionRequirement(
  required: unknown,
): readonly AdminPermission[] | null {
  if (!Array.isArray(required) || required.length === 0) return null;
  const permissions: AdminPermission[] = [];
  for (const permission of required) {
    if (!isAdminPermission(permission)) return null;
    permissions.push(permission);
  }
  return permissions;
}

/** Pure staff-facet permission policy, NOT proof of session purpose or MFA.
 * Only a current active persisted membership may supply the role.
 * No legacy role or configured operator fallback, even on unknown values.
 */
export function hasPersistedAdminPermission(staffRole: unknown, permission: unknown): boolean {
  if (!isAdminPermission(permission)) return false;
  switch (staffRole) {
    case 'SUPER_ADMIN':
      return PERSISTED_SUPER_ADMIN_ALLOWED.has(permission);
    case 'ADMIN':
      return permission === 'admin.console.read';
    default:
      return false;
  }
}

/** Every explicit requirement must pass; an empty/malformed set never grants. */
export function hasPersistedAdminPermissions(staffRole: unknown, required: unknown): boolean {
  const permissions = parseAdminPermissionRequirement(required);
  return (
    permissions !== null &&
    permissions.every((permission) => hasPersistedAdminPermission(staffRole, permission))
  );
}
