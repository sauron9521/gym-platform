import { createHash } from 'node:crypto';

import type {
  AccountStatus,
  AdminMembershipOrigin,
  AdminMembershipStatus,
  AdminStaffRole,
  Role,
} from '#prisma/client';
import { parseOperatorSuperAdminIds } from '#common/rbac/operator-superadmin-allowlist';

export type LegacyAdminInventoryRow = {
  id: string;
  role: Role;
  status: AccountStatus;
  deletedAt: Date | null;
  adminMembership: {
    role: AdminStaffRole;
    status: AdminMembershipStatus;
    origin: AdminMembershipOrigin;
    grantedAt: Date | null;
    grantedById: string | null;
    revokedAt: Date | null;
    revokedById: string | null;
    updatedAt: Date;
  } | null;
};

export function parseReconciliationOperators(raw: unknown) {
  const ids = [...parseOperatorSuperAdminIds(raw)].sort();
  return {
    state:
      ids.length > 0
        ? ('VALID' as const)
        : raw === undefined || raw === ''
          ? ('MISSING' as const)
          : ('INVALID' as const),
    ids,
  };
}

export type ReconciliationIssue =
  | 'MISSING_OPERATOR_LIST'
  | 'INVALID_OPERATOR_LIST'
  | 'NO_ELIGIBLE_OPERATOR'
  | 'OPERATOR_NOT_FOUND'
  | 'OPERATOR_NOT_ELIGIBLE'
  | 'NONCANONICAL_ID'
  | 'DUPLICATE_ID'
  | 'MISSING_INVENTORY'
  | 'REVOKED_MEMBERSHIP'
  | 'MEMBERSHIP_WITHOUT_LEGACY_ADMIN'
  | 'ACTIVE_MEMBERSHIP_MISMATCH';

export function buildAdminMembershipReconciliation(
  rows: readonly LegacyAdminInventoryRow[],
  rawOperators: unknown,
) {
  const operators = parseReconciliationOperators(rawOperators);
  const listed = new Set(operators.ids);
  const byId = new Map<string, LegacyAdminInventoryRow>();
  const issues: { code: ReconciliationIssue; userId?: string }[] = [];
  if (operators.state !== 'VALID')
    issues.push({
      code: operators.state === 'MISSING' ? 'MISSING_OPERATOR_LIST' : 'INVALID_OPERATOR_LIST',
    });
  // Sort input and reject ambiguous or noncanonical IDs rather than silently
  // associating two identities with the same normalized operator entry.
  for (const row of [...rows].sort((a, b) => a.id.localeCompare(b.id))) {
    if (row.id !== row.id.toLowerCase()) issues.push({ code: 'NONCANONICAL_ID', userId: row.id });
    if (byId.has(row.id)) issues.push({ code: 'DUPLICATE_ID', userId: row.id });
    else byId.set(row.id, row);
  }
  for (const id of operators.ids) {
    if (!byId.has(id)) issues.push({ code: 'OPERATOR_NOT_FOUND', userId: id });
  }

  let eligibleOperators = 0;
  const accounts = [...byId.values()].map((row) => {
    const configuredOperator = listed.has(row.id);
    const eligibleLegacy =
      row.role === 'ADMIN' && row.status === 'ACTIVE' && row.deletedAt === null;
    const membership = row.adminMembership;
    // This is a proposed migration mapping, never a current permission.
    const proposedRole: AdminStaffRole | null =
      operators.state === 'VALID' && eligibleLegacy && membership?.status !== 'REVOKED'
        ? configuredOperator
          ? 'SUPER_ADMIN'
          : 'ADMIN'
        : null;

    if (configuredOperator && !eligibleLegacy)
      issues.push({ code: 'OPERATOR_NOT_ELIGIBLE', userId: row.id });
    if (configuredOperator && eligibleLegacy && membership?.status !== 'REVOKED')
      eligibleOperators++;
    if (row.role === 'ADMIN' && row.deletedAt === null && !membership) {
      issues.push({ code: 'MISSING_INVENTORY', userId: row.id });
    }
    if (membership && (row.role !== 'ADMIN' || row.deletedAt !== null)) {
      issues.push({ code: 'MEMBERSHIP_WITHOUT_LEGACY_ADMIN', userId: row.id });
    }
    if (membership?.status === 'REVOKED') {
      issues.push({ code: 'REVOKED_MEMBERSHIP', userId: row.id });
    }
    if (membership?.status === 'ACTIVE' && (!eligibleLegacy || membership.role !== proposedRole)) {
      issues.push({ code: 'ACTIVE_MEMBERSHIP_MISMATCH', userId: row.id });
    }

    return {
      userId: row.id,
      legacyRole: row.role,
      accountStatus: row.status,
      deleted: row.deletedAt !== null,
      configuredOperator,
      membershipRole: membership?.role ?? null,
      membershipStatus: membership?.status ?? null,
      origin: membership?.origin ?? null,
      proposedRole,
    };
  });
  if (eligibleOperators === 0) issues.push({ code: 'NO_ELIGIBLE_OPERATOR' });
  issues.sort(
    (a, b) => a.code.localeCompare(b.code) || (a.userId ?? '').localeCompare(b.userId ?? ''),
  );

  // Bind review to the complete minimal snapshot, including lifecycle evidence
  // that is intentionally not emitted as human-facing PII.
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        version: 1,
        operatorState: operators.state,
        operatorIds: operators.ids,
        rows: [...byId.values()].map((row) => ({
          id: row.id,
          role: row.role,
          status: row.status,
          deletedAt: row.deletedAt?.toISOString() ?? null,
          membership: row.adminMembership
            ? {
                role: row.adminMembership.role,
                status: row.adminMembership.status,
                origin: row.adminMembership.origin,
                grantedAt: row.adminMembership.grantedAt?.toISOString() ?? null,
                grantedById: row.adminMembership.grantedById,
                revokedAt: row.adminMembership.revokedAt?.toISOString() ?? null,
                revokedById: row.adminMembership.revokedById,
                updatedAt: row.adminMembership.updatedAt.toISOString(),
              }
            : null,
        })),
        issues,
      }),
    )
    .digest('hex');

  return {
    version: 1 as const,
    mode: 'READ_ONLY_REVIEW' as const,
    operatorConfig: operators.state,
    configuredOperatorCount: operators.ids.length,
    eligibleOperatorCount: eligibleOperators,
    accounts,
    issues,
    reviewState: issues.length ? ('BLOCKED' as const) : ('REVIEW_REQUIRED' as const),
    fingerprint,
  };
}
