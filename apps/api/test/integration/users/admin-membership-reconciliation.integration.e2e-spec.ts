import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../../../src/infra/database/generated/prisma/client.js';
import { readAdminMembershipReconciliation } from '../../../prisma/admin-membership-reconciliation.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('Admin membership reconciliation (PostgreSQL read-only)', () => {
  let prisma: PrismaClient;
  let databaseName: string;
  const ids: string[] = [];
  beforeAll(async () => {
    useTestDatabase();
    const url = process.env.TEST_DATABASE_URL!;
    databaseName = decodeURIComponent(new URL(url).pathname.slice(1));
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  });
  afterAll(async () => {
    try {
      if (prisma && ids.length) {
        await prisma.adminMembership.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    } finally {
      await prisma?.$disconnect();
    }
  });
  async function account(role: 'ADMIN' | 'ATHLETE', status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE') {
    const id = randomUUID();
    await prisma.user.create({
      data: {
        id,
        role,
        status,
        email: `reconcile-${id}@example.test`,
        passwordHash: 'fixture-only',
      },
    });
    ids.push(id);
    return id;
  }
  it('reports only a proposed mapping; detects drift and never updates accounts or memberships', async () => {
    const operatorId = await account('ADMIN');
    const lateAdminId = await account('ADMIN');
    const suspendedId = await account('ADMIN', 'SUSPENDED');
    const athleteId = await account('ATHLETE');
    await prisma.adminMembership.create({
      data: { userId: operatorId, origin: 'LEGACY_ADMIN_INVENTORY' },
    });
    await prisma.adminMembership.create({
      data: { userId: suspendedId, origin: 'LEGACY_ADMIN_INVENTORY' },
    });
    const before = await prisma.adminMembership.findMany({
      where: { userId: { in: ids } },
      orderBy: { userId: 'asc' },
    });
    const report = await readAdminMembershipReconciliation(
      prisma,
      databaseName,
      operatorId + ',' + athleteId + ',' + suspendedId,
    );
    expect(report.reviewState).toBe('BLOCKED');
    expect(report.accounts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: operatorId,
          proposedRole: 'SUPER_ADMIN',
          membershipStatus: 'PENDING_REVIEW',
        }),
        expect.objectContaining({ userId: lateAdminId, membershipStatus: null }),
        expect.objectContaining({ userId: suspendedId, proposedRole: null }),
        expect.objectContaining({ userId: athleteId, proposedRole: null }),
      ]),
    );
    expect(report.issues).toEqual(
      expect.arrayContaining([
        { code: 'MISSING_INVENTORY', userId: lateAdminId },
        { code: 'OPERATOR_NOT_ELIGIBLE', userId: athleteId },
        { code: 'OPERATOR_NOT_ELIGIBLE', userId: suspendedId },
      ]),
    );
    expect(
      await prisma.adminMembership.findMany({
        where: { userId: { in: ids } },
        orderBy: { userId: 'asc' },
      }),
    ).toEqual(before);
    expect(
      await prisma.user.findUniqueOrThrow({
        where: { id: operatorId },
        select: { role: true, status: true },
      }),
    ).toEqual({ role: 'ADMIN', status: 'ACTIVE' });
    expect(JSON.stringify(report)).not.toContain('fixture-only');
    expect(JSON.stringify(report)).not.toContain('@example.test');
    await expect(
      readAdminMembershipReconciliation(
        prisma,
        databaseName,
        operatorId + ',' + athleteId + ',' + suspendedId,
      ),
    ).resolves.toMatchObject({ fingerprint: report.fingerprint });
    await prisma.user.update({ where: { id: operatorId }, data: { status: 'SUSPENDED' } });
    expect(
      (await readAdminMembershipReconciliation(prisma, databaseName, operatorId)).fingerprint,
    ).not.toBe(report.fingerprint);
  });
  it('refuses a different database target and invalid configuration never maps privileges', async () => {
    await expect(
      readAdminMembershipReconciliation(prisma, databaseName + '_wrong', undefined),
    ).rejects.toThrow('Database name mismatch');
    const report = await readAdminMembershipReconciliation(prisma, databaseName, '*');
    expect(report.reviewState).toBe('BLOCKED');
    expect(report.accounts.every((row) => row.proposedRole === null)).toBe(true);
  });
});
