import type { Prisma } from '#prisma/client';
import { persistedAdminPendingMetadata } from '../policies/persisted-admin-session.policy.js';

/**
 * Exact pending-record selection after resolving the owner and current epoch.
 * This is a data filter, not proof of authentication, lifetime or permission.
 * No broad legacy scope or optional epoch; no database operation here.
 */
export function persistedAdminPendingScope(
  sessionId: string,
  userId: string,
  sessionEpoch: string,
): Prisma.SessionWhereInput {
  if (
    typeof sessionId !== 'string' ||
    !sessionId.trim() ||
    typeof userId !== 'string' ||
    !userId.trim()
  ) {
    throw new Error('Exact pending session and owner required');
  }
  const metadata = persistedAdminPendingMetadata(sessionEpoch);
  return {
    id: sessionId,
    userId,
    mfa: 'pending',
    AND: [
      { metadata: { path: ['purpose'], equals: metadata.purpose } },
      { metadata: { path: ['adminMfaFlow'], equals: metadata.adminMfaFlow } },
      { metadata: { path: ['adminMembershipEpoch'], equals: metadata.adminMembershipEpoch } },
    ],
  };
}
