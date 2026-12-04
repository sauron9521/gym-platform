import { describe, expect, it } from 'vitest';
import {
  ADMIN_PERMISSIONS,
  hasPersistedAdminPermission,
  hasPersistedAdminPermissions,
  parseAdminPermissionRequirement,
} from './admin-permissions.js';

describe('Canonical persisted Admin permission policy', () => {
  const sparse: unknown[] = [];
  sparse.length = 1;
  const expectedSuperAdmin = [
    'admin.console.read',
    'admin.metrics.read',
    'admin.exercises.manage',
    'admin.categories.manage',
    'admin.accounts.read',
    'admin.accounts.manage',
    'admin.roles.assign',
    'admin.audit.read',
  ];
  it('enumerates the exact compatibility map rather than granting a registry wildcard', () => {
    for (const permission of ADMIN_PERMISSIONS) {
      expect(hasPersistedAdminPermission('SUPER_ADMIN', permission)).toBe(
        expectedSuperAdmin.includes(permission),
      );
      expect(hasPersistedAdminPermission('ADMIN', permission)).toBe(
        permission === 'admin.console.read',
      );
      expect(hasPersistedAdminPermission('MODERATOR', permission)).toBe(false);
    }
    for (const permission of expectedSuperAdmin)
      expect(hasPersistedAdminPermission('SUPER_ADMIN', permission)).toBe(true);
  });
  it.each([undefined, null, 'ATHLETE', 'TRAINER', 'SUPERADMIN', '', {}, true])(
    'denies unknown/missing staff role %j',
    (role) => {
      for (const permission of ADMIN_PERMISSIONS)
        expect(hasPersistedAdminPermission(role, permission)).toBe(false);
    },
  );
  it.each(
    [undefined, null, '', '*', 'admin.future.permission', true, {}, ['admin.console.read']].map(
      (permission) => ({ permission }),
    ),
  )('denies unknown/malformed permission %j', ({ permission }) => {
    expect(hasPersistedAdminPermission('SUPER_ADMIN', permission)).toBe(false);
    expect(hasPersistedAdminPermission('ADMIN', permission)).toBe(false);
  });
  it.each(
    [
      undefined,
      null,
      [],
      {},
      'admin.console.read',
      [null],
      ['admin.console.read', 'admin.future.permission'],
      sparse,
    ].map((required) => ({ required })),
  )('denies malformed cumulative requirements %j', ({ required }) => {
    expect(parseAdminPermissionRequirement(required)).toBeNull();
    expect(hasPersistedAdminPermissions('SUPER_ADMIN', required)).toBe(false);
  });
  it('requires all explicit permissions and copies validated input', () => {
    expect(hasPersistedAdminPermissions('SUPER_ADMIN', ADMIN_PERMISSIONS)).toBe(true);
    expect(
      hasPersistedAdminPermissions('ADMIN', ['admin.console.read', 'admin.roles.assign']),
    ).toBe(false);
    expect(hasPersistedAdminPermissions('ADMIN', ['admin.console.read'])).toBe(true);
    expect(hasPersistedAdminPermissions('MODERATOR', ['admin.console.read'])).toBe(false);
    const source = ['admin.console.read', 'admin.roles.assign'];
    const checked = parseAdminPermissionRequirement(source);
    source.pop();
    expect(checked).toEqual(['admin.console.read', 'admin.roles.assign']);
  });
});
