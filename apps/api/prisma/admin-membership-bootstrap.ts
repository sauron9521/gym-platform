import { z } from 'zod';
import type { Prisma, PrismaClient } from '../src/infra/database/generated/prisma/client.js';
import { collectAdminMembershipReconciliation } from './admin-membership-reconciliation.js';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const approvalSchema = z.strictObject({
  userId: z.uuid().refine((id) => id === id.toLowerCase()),
  environment: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/),
  databaseName: z.string().min(1).max(63),
  reviewFingerprint: hash,
  approvalDigest: hash,
  confirmation: z.literal('APPLY_FIRST_SUPER_ADMIN'),
});
export type BootstrapApproval = z.input<typeof approvalSchema>;

/**
 * Offline maintenance transaction only. The approval digest references a
 * separately verified owner approval artifact; it is not a signature or
 * an application credential. Never expose this primitive via HTTP or seed.
 */
export async function applyFirstAdminMembershipInTransaction(
  tx: Prisma.TransactionClient,
  rawApproval: BootstrapApproval,
  rawOperators: unknown,
) {
  const approval = approvalSchema.parse(rawApproval);
  // Deliberate maintenance-only table locks: serialize bootstrap and prevent
  // phantom legacy accounts/memberships while comparing the reviewed inventory.
  // NOWAIT prevents reverse-order blocking with normal application writers.
  await tx.$executeRaw`LOCK TABLE "users", "admin_memberships", "admin_membership_bootstrap_receipts" IN SHARE ROW EXCLUSIVE MODE NOWAIT`;
  const report = await collectAdminMembershipReconciliation(
    tx,
    approval.databaseName,
    rawOperators,
  );
  const existing = await tx.adminMembershipBootstrapReceipt.findUnique({ where: { slot: 1 } });
  const candidate = report.accounts.find((account) => account.userId === approval.userId);
  if (existing) {
    // A retry never reactivates a revoked/demoted account or changes a receipt.
    if (
      existing.userId === approval.userId &&
      existing.environment === approval.environment &&
      existing.databaseName === approval.databaseName &&
      existing.reviewFingerprint === approval.reviewFingerprint &&
      existing.approvalDigest === approval.approvalDigest &&
      report.reviewState === 'REVIEW_REQUIRED' &&
      candidate?.proposedRole === 'SUPER_ADMIN' &&
      candidate.membershipStatus === 'ACTIVE' &&
      candidate.origin === 'OPERATOR_BOOTSTRAP'
    ) {
      const membership = await tx.adminMembership.findUnique({
        where: { userId: approval.userId },
      });
      if (membership?.bootstrapReceiptUserId === existing.userId)
        return { kind: 'already_applied' as const };
    }
    throw new Error('Bootstrap already consumed or no longer eligible');
  }
  if (
    report.reviewState !== 'REVIEW_REQUIRED' ||
    report.fingerprint !== approval.reviewFingerprint
  ) {
    throw new Error('Review blocked or fingerprint changed');
  }
  if (
    !candidate ||
    candidate.proposedRole !== 'SUPER_ADMIN' ||
    candidate.membershipStatus !== 'PENDING_REVIEW' ||
    candidate.origin !== 'LEGACY_ADMIN_INVENTORY'
  )
    throw new Error('Candidate not eligible');
  // Bootstrap is only the first membership authority; do not bypass an
  // existing explicit grant or repurpose a prior revoked membership.
  if (await tx.adminMembership.count({ where: { status: 'ACTIVE' } })) {
    throw new Error('Active membership already exists');
  }
  const receipt = await tx.adminMembershipBootstrapReceipt.create({
    data: {
      userId: approval.userId,
      environment: approval.environment,
      databaseName: approval.databaseName,
      reviewFingerprint: approval.reviewFingerprint,
      approvalDigest: approval.approvalDigest,
    },
  });
  await tx.adminMembership.update({
    where: { userId: approval.userId, status: 'PENDING_REVIEW', origin: 'LEGACY_ADMIN_INVENTORY' },
    data: {
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      origin: 'OPERATOR_BOOTSTRAP',
      grantedAt: receipt.occurredAt,
      bootstrapReceiptUserId: receipt.userId,
    },
  });
  return { kind: 'applied' as const };
}

export async function applyFirstAdminMembership(
  prisma: PrismaClient,
  approval: BootstrapApproval,
  rawOperators: unknown,
) {
  return prisma.$transaction(
    (tx) => applyFirstAdminMembershipInTransaction(tx, approval, rawOperators),
    { isolationLevel: 'ReadCommitted', timeout: 10_000 },
  );
}
