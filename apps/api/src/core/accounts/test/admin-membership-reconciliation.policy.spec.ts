import { describe, expect, it } from 'vitest';
import {
  buildAdminMembershipReconciliation,
  type LegacyAdminInventoryRow,
} from '../policies/admin-membership-reconciliation.policy.js';

const operatorId = 'f09d7567-626e-45d8-99f1-829ce4204fbd';
const secondId = 'd09c7567-626e-45d8-99f1-829ce4204fbd';
const timestamp = new Date('2026-12-03T12:00:00Z');
const pending = {
  role: 'ADMIN' as const,
  status: 'PENDING_REVIEW' as const,
  origin: 'LEGACY_ADMIN_INVENTORY' as const,
  grantedAt: null,
  grantedById: null,
  revokedAt: null,
  revokedById: null,
  updatedAt: timestamp,
};
function row(
  id = operatorId,
  patch: Partial<LegacyAdminInventoryRow> = {},
): LegacyAdminInventoryRow {
  return {
    id,
    role: 'ADMIN',
    status: 'ACTIVE',
    deletedAt: null,
    adminMembership: pending,
    ...patch,
  };
}
describe('legacy Admin membership reconciliation (read-only policy)', () => {
  it('proposes only existing valid active configured operators as Super Admin; never grants', () => {
    const report = buildAdminMembershipReconciliation(
      [row(), row(secondId)],
      operatorId.toUpperCase(),
    );
    expect(report).toMatchObject({
      mode: 'READ_ONLY_REVIEW',
      reviewState: 'REVIEW_REQUIRED',
      configuredOperatorCount: 1,
      eligibleOperatorCount: 1,
      issues: [],
    });
    expect(report.accounts).toEqual([
      expect.objectContaining({
        userId: secondId,
        proposedRole: 'ADMIN',
        membershipStatus: 'PENDING_REVIEW',
      }),
      expect.objectContaining({
        userId: operatorId,
        proposedRole: 'SUPER_ADMIN',
        membershipStatus: 'PENDING_REVIEW',
      }),
    ]);
    expect(report.fingerprint).toMatch(/^[a-f0-9]{64}$/);
  });
  it.each([undefined, '', '*', operatorId + ',invalid', operatorId + ',' + operatorId])(
    'fails closed for missing or invalid config %s',
    (raw) => {
      const report = buildAdminMembershipReconciliation([row()], raw);
      expect(report.reviewState).toBe('BLOCKED');
      expect(report.accounts[0]?.proposedRole).toBeNull();
      expect(report.eligibleOperatorCount).toBe(0);
      expect(report.issues.map((i) => i.code)).toContain(
        raw === undefined || raw === '' ? 'MISSING_OPERATOR_LIST' : 'INVALID_OPERATOR_LIST',
      );
    },
  );
  it.each([
    { role: 'ATHLETE' as const },
    { role: 'TRAINER' as const },
    { status: 'SUSPENDED' as const },
    { deletedAt: timestamp },
  ])('rejects a configured operator that is not a current active legacy Admin: %j', (patch) => {
    const report = buildAdminMembershipReconciliation([row(operatorId, patch)], operatorId);
    expect(report.reviewState).toBe('BLOCKED');
    expect(report.accounts[0]?.proposedRole).toBeNull();
    expect(report.issues).toContainEqual({ code: 'OPERATOR_NOT_ELIGIBLE', userId: operatorId });
  });
  it('detects unknown operator, missing inventory, and nonlegacy membership without promoting anyone', () => {
    const report = buildAdminMembershipReconciliation(
      [row(secondId, { adminMembership: null }), row('other', { role: 'ATHLETE' })],
      operatorId,
    );
    expect(report.reviewState).toBe('BLOCKED');
    expect(report.issues).toEqual(
      expect.arrayContaining([
        { code: 'OPERATOR_NOT_FOUND', userId: operatorId },
        { code: 'MISSING_INVENTORY', userId: secondId },
        { code: 'MEMBERSHIP_WITHOUT_LEGACY_ADMIN', userId: 'other' },
      ]),
    );
  });
  it('blocks revoked memberships and unexpected active elevated mappings', () => {
    const report = buildAdminMembershipReconciliation(
      [
        row(operatorId, { adminMembership: { ...pending, status: 'REVOKED' } }),
        row(secondId, { adminMembership: { ...pending, status: 'ACTIVE', role: 'SUPER_ADMIN' } }),
      ],
      operatorId,
    );
    expect(report.reviewState).toBe('BLOCKED');
    expect(report.eligibleOperatorCount).toBe(0);
    expect(
      report.accounts.find((account) => account.userId === operatorId)?.proposedRole,
    ).toBeNull();
    expect(report.issues).toEqual(
      expect.arrayContaining([
        { code: 'REVOKED_MEMBERSHIP', userId: operatorId },
        { code: 'ACTIVE_MEMBERSHIP_MISMATCH', userId: secondId },
      ]),
    );
  });
  it('blocks duplicate and noncanonical identities', () => {
    const report = buildAdminMembershipReconciliation(
      [row(), row(), row(operatorId.toUpperCase())],
      operatorId,
    );
    expect(report.reviewState).toBe('BLOCKED');
    expect(report.issues).toEqual(
      expect.arrayContaining([
        { code: 'DUPLICATE_ID', userId: operatorId },
        { code: 'NONCANONICAL_ID', userId: operatorId.toUpperCase() },
      ]),
    );
  });
  it('binds the fingerprint to ordered inventory, config and lifecycle evidence', () => {
    const rows = [row(), row(secondId)];
    const first = buildAdminMembershipReconciliation(rows, operatorId + ',' + secondId);
    expect(
      buildAdminMembershipReconciliation([...rows].reverse(), secondId + ',' + operatorId)
        .fingerprint,
    ).toBe(first.fingerprint);
    expect(buildAdminMembershipReconciliation(rows, operatorId).fingerprint).not.toBe(
      first.fingerprint,
    );
    expect(
      buildAdminMembershipReconciliation(
        [
          row(operatorId, {
            adminMembership: { ...pending, updatedAt: new Date(timestamp.getTime() + 1) },
          }),
          row(secondId),
        ],
        operatorId + ',' + secondId,
      ).fingerprint,
    ).not.toBe(first.fingerprint);
  });
});
