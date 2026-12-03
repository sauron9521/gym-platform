import type { PrismaClient } from '../src/infra/database/generated/prisma/client.js';
import {
  buildAdminMembershipReconciliation,
  parseReconciliationOperators,
} from '../src/core/accounts/policies/admin-membership-reconciliation.policy.js';

const MAX_REVIEW_ACCOUNTS = 1000;

/** Offline review only, never invoked by a request or startup. */
export async function readAdminMembershipReconciliation(
  prisma: PrismaClient,
  expectedDatabase: string,
  rawOperators: unknown,
) {
  if (!expectedDatabase.trim()) throw new Error('Expected database name is required');
  const { ids } = parseReconciliationOperators(rawOperators);
  return prisma.$transaction(
    async (tx) => {
      // A database-enforced read-only, repeatable snapshot. The explicit target
      // check is a second guard, not a substitute for the operator verifying host.
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [database] = await tx.$queryRaw<
        Array<{ name: string }>
      >`SELECT current_database() AS name`;
      if (database?.name !== expectedDatabase) throw new Error('Database name mismatch');
      const rows = await tx.user.findMany({
        where: {
          OR: [{ role: 'ADMIN' }, { adminMembership: { isNot: null } }, { id: { in: ids } }],
        },
        select: {
          id: true,
          role: true,
          status: true,
          deletedAt: true,
          adminMembership: {
            select: {
              role: true,
              status: true,
              origin: true,
              grantedAt: true,
              grantedById: true,
              revokedAt: true,
              revokedById: true,
              updatedAt: true,
            },
          },
        },
        orderBy: { id: 'asc' },
        take: MAX_REVIEW_ACCOUNTS + 1,
      });
      if (rows.length > MAX_REVIEW_ACCOUNTS)
        throw new Error('Review inventory exceeds bounded limit');
      return buildAdminMembershipReconciliation(rows, rawOperators);
    },
    { isolationLevel: 'RepeatableRead', timeout: 10_000 },
  );
}
