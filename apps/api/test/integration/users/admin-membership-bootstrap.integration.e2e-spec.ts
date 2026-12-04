import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../../../src/infra/database/generated/prisma/client.js';
import {
  applyFirstAdminMembership,
  applyFirstAdminMembershipInTransaction,
  type BootstrapApproval,
} from '../../../prisma/admin-membership-bootstrap.js';
import { readAdminMembershipReconciliation } from '../../../prisma/admin-membership-reconciliation.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('First Admin membership bootstrap (PostgreSQL)', () => {
  let prisma: PrismaClient;
  let databaseName: string;
  let userId: string;
  let otherId: string;
  let approval: BootstrapApproval;
  const rollback = new Error('fixture rollback');
  beforeAll(async () => {
    useTestDatabase();
    const url = process.env.TEST_DATABASE_URL!;
    databaseName = decodeURIComponent(new URL(url).pathname.slice(1));
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
    userId = randomUUID();
    otherId = randomUUID();
    for (const id of [userId, otherId]) {
      await prisma.user.create({
        data: { id, email: `bootstrap-${id}@example.test`, passwordHash: 'fixture', role: 'ADMIN' },
      });
      await prisma.adminMembership.create({
        data: { userId: id, origin: 'LEGACY_ADMIN_INVENTORY' },
      });
    }
    const report = await readAdminMembershipReconciliation(
      prisma,
      databaseName,
      userId + ',' + otherId,
    );
    expect(report.reviewState).toBe('REVIEW_REQUIRED');
    approval = {
      userId,
      environment: 'fixture',
      databaseName,
      reviewFingerprint: report.fingerprint,
      approvalDigest: 'a'.repeat(64),
      confirmation: 'APPLY_FIRST_SUPER_ADMIN',
    };
  });
  afterAll(async () => {
    try {
      if (prisma) {
        await prisma.adminMembership.deleteMany({ where: { userId: { in: [userId, otherId] } } });
        await prisma.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
      }
    } finally {
      await prisma?.$disconnect();
    }
  });
  it('rejects changed review, wrong database and unlisted candidate without writing', async () => {
    const operators = userId + ',' + otherId;
    await expect(
      applyFirstAdminMembership(
        prisma,
        { ...approval, reviewFingerprint: 'b'.repeat(64) },
        operators,
      ),
    ).rejects.toThrow('fingerprint changed');
    await expect(
      applyFirstAdminMembership(
        prisma,
        { ...approval, databaseName: databaseName + '_wrong' },
        operators,
      ),
    ).rejects.toThrow('Database name mismatch');
    await expect(applyFirstAdminMembership(prisma, approval, otherId)).rejects.toThrow(
      'fingerprint changed',
    );
    expect(await prisma.adminMembershipBootstrapReceipt.count()).toBe(0);
    expect(await prisma.adminMembership.findUnique({ where: { userId } })).toMatchObject({
      status: 'PENDING_REVIEW',
    });
  });
  it('atomically creates one receipt and membership, retries exact approval and refuses another candidate', async () => {
    const operators = userId + ',' + otherId;
    // Roll back the successful scenario so the singleton never pollutes the shared test DB.
    await expect(
      prisma.$transaction(
        async (tx) => {
          await expect(
            applyFirstAdminMembershipInTransaction(tx, approval, operators),
          ).resolves.toEqual({ kind: 'applied' });
          expect(await tx.adminMembership.findUnique({ where: { userId } })).toMatchObject({
            role: 'SUPER_ADMIN',
            status: 'ACTIVE',
            origin: 'OPERATOR_BOOTSTRAP',
            grantedById: null,
            bootstrapReceiptUserId: userId,
          });
          expect(
            await tx.adminMembershipBootstrapReceipt.findUnique({ where: { slot: 1 } }),
          ).toMatchObject({
            userId,
            reviewFingerprint: approval.reviewFingerprint,
            approvalDigest: approval.approvalDigest,
          });
          await expect(
            applyFirstAdminMembershipInTransaction(tx, approval, operators),
          ).resolves.toEqual({ kind: 'already_applied' });
          await expect(
            applyFirstAdminMembershipInTransaction(tx, { ...approval, userId: otherId }, operators),
          ).rejects.toThrow('already consumed');
          expect(await tx.adminMembership.findUnique({ where: { userId: otherId } })).toMatchObject(
            { status: 'PENDING_REVIEW' },
          );
          throw rollback;
        },
        { timeout: 10_000 },
      ),
    ).rejects.toBe(rollback);
    expect(await prisma.adminMembershipBootstrapReceipt.count()).toBe(0);
    expect(await prisma.adminMembership.findUnique({ where: { userId } })).toMatchObject({
      status: 'PENDING_REVIEW',
      bootstrapReceiptUserId: null,
    });
  });
  it('fails closed on concurrent account writes rather than waiting in reverse order', async () => {
    await prisma.$transaction(
      async (tx) => {
        await tx.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
        await expect(
          applyFirstAdminMembership(prisma, approval, userId + ',' + otherId),
        ).rejects.toThrow();
        await tx.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
      },
      { timeout: 10_000 },
    );
    expect(await prisma.adminMembershipBootstrapReceipt.count()).toBe(0);
  });
  it('cannot mutate a bootstrap receipt or grant via bootstrap without the matching receipt', async () => {
    await expect(
      prisma.adminMembership.update({
        where: { userId },
        data: {
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          origin: 'OPERATOR_BOOTSTRAP',
          grantedAt: new Date(),
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.$transaction(async (tx) => {
        await applyFirstAdminMembershipInTransaction(tx, approval, userId + ',' + otherId);
        await tx.adminMembershipBootstrapReceipt.update({
          where: { userId },
          data: { approvalDigest: 'c'.repeat(64) },
        });
      }),
    ).rejects.toThrow();
    expect(await prisma.adminMembershipBootstrapReceipt.count()).toBe(0);
    expect(await prisma.adminMembership.findUnique({ where: { userId } })).toMatchObject({
      status: 'PENDING_REVIEW',
    });
  });
});
