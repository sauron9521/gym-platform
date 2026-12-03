import { Injectable } from '@nestjs/common';
import { Prisma, type AdminStaffRole, type Role } from '#prisma/client';
import { PrismaService } from '#infra/database/index';
import type { StaffMembershipSnapshot } from '../policies/admin-membership-shadow.policy.js';

@Injectable()
export class AdminMembershipRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** One statement: account eligibility and membership come from the same snapshot. */
  async findCurrentSnapshot(userId: string): Promise<StaffMembershipSnapshot | null> {
    const rows = await this.prisma.$queryRaw<StaffMembershipSnapshot[]>`
      SELECT u."role" AS "legacyRole", m."role" AS "staffRole"
      FROM "users" u
      LEFT JOIN "admin_memberships" m ON m."user_id" = u."id" AND m."status" = 'ACTIVE'
      WHERE u."id" = ${userId} AND u."status" = 'ACTIVE' AND u."deleted_at" IS NULL
    `;
    return rows.length === 1 ? rows[0]! : null;
  }

  /**
   * User then membership, both shared locks retained through the caller's tx.
   * All membership mutation paths must respect this order. Resource-first
   * callers use skip-locked and fail closed rather than wait in reverse order.
   * A missing/skipped membership is always denial; no fallback on absence.
   */
  async findCurrentRoleForWrite(
    tx: Prisma.TransactionClient,
    userId: string,
    lockMode?: 'skip-locked',
  ): Promise<AdminStaffRole | null> {
    const skip = lockMode === 'skip-locked' ? Prisma.sql`SKIP LOCKED` : Prisma.empty;
    const accounts = await tx.$queryRaw<Array<{ role: Role }>>`
      SELECT "role" FROM "users"
      WHERE "id" = ${userId} AND "status" = 'ACTIVE' AND "deleted_at" IS NULL
      FOR SHARE ${skip}
    `;
    if (accounts.length !== 1) return null;
    const memberships = await tx.$queryRaw<Array<{ role: AdminStaffRole }>>`
      SELECT "role" FROM "admin_memberships"
      WHERE "user_id" = ${userId} AND "status" = 'ACTIVE'
      FOR SHARE ${skip}
    `;
    return memberships.length === 1 ? memberships[0]!.role : null;
  }
}
