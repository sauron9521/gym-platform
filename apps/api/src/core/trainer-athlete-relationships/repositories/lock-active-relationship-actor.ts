import type { Prisma } from '#prisma/client';

/** Hold the actor's account status/role stable through cleanup, without
 * requiring current Trainer approval or locking the counterpart account. */
export async function lockActiveRelationshipActor(
  tx: Prisma.TransactionClient,
  actorId: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users"
    WHERE "id" = ${actorId}
      AND "deleted_at" IS NULL AND "status" = 'ACTIVE' AND "role" <> 'ADMIN'
    FOR NO KEY UPDATE
  `;
  return rows.length === 1;
}
