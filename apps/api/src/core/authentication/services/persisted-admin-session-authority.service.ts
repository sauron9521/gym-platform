import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '#prisma/client';
import {
  parseAdminPermissionRequirement,
  type AdminPermission,
} from '#common/rbac/admin-permissions';
import { ADMIN_MEMBERSHIP_READER, type AdminMembershipReader } from '#core/accounts/public-api';
import { authSessionSelect } from '../selects/auth-session.select.js';
import { toSessionRecord } from '../mappers/auth-session.mapper.js';
import { permitsPersistedAdminSession } from '../policies/persisted-admin-session.policy.js';

/**
 * Dormant persisted Admin authorization boundary. No HTTP caller, session
 * issuance, cookie handling or mode switch. Only an authenticated dedicated
 * Admin cookie provider may supply its server-derived exact session ID.
 * The caller owns the transaction through the protected operation.
 */
@Injectable()
export class PersistedAdminSessionAuthorityService {
  constructor(
    @Inject(ADMIN_MEMBERSHIP_READER) private readonly memberships: AdminMembershipReader,
  ) {}

  async permits(
    tx: Prisma.TransactionClient,
    principal: { userId: string; sessionId: string },
    required: readonly AdminPermission[],
    lockMode?: 'skip-locked',
  ): Promise<boolean> {
    const permissions = parseAdminPermissionRequirement(required);
    const { userId, sessionId } = principal;
    if (
      !permissions ||
      typeof userId !== 'string' ||
      !userId ||
      typeof sessionId !== 'string' ||
      !sessionId
    )
      return false;
    // Consistent owner -> membership -> session order. A skipped or deleted
    // session is denial, not permission to read a different token.
    const authority = await this.memberships.readSessionAuthorityForWrite(tx, userId, lockMode);
    if (!authority) return false;
    const scope = { id: sessionId, userId };
    // A guarded update is not needed: lock the exact session while the caller
    // performs its protected operation. Prisma query uses fixed literals.
    const locked =
      lockMode === 'skip-locked'
        ? await tx.$queryRaw<
            Array<{ id: string }>
          >`SELECT "id" FROM "sessions" WHERE "id" = ${sessionId} AND "user_id" = ${userId} FOR SHARE SKIP LOCKED`
        : await tx.$queryRaw<
            Array<{ id: string }>
          >`SELECT "id" FROM "sessions" WHERE "id" = ${sessionId} AND "user_id" = ${userId} FOR SHARE`;
    if (locked.length !== 1) return false;
    const row = await tx.session.findFirst({
      where: { ...scope, user: { mfaAuthenticator: { is: { confirmed: true } } } },
      select: authSessionSelect,
    });
    return (
      row !== null &&
      permitsPersistedAdminSession(toSessionRecord(row), userId, authority, permissions, Date.now())
    );
  }
}
