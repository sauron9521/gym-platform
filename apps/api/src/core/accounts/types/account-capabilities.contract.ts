import type { Prisma } from '#prisma/client';
import type { AccountCapabilities } from '../policies/account-capabilities.policy.js';

/** Injected account capability reads; write checks must reuse the caller's transaction. */
export interface AccountCapabilitiesReader {
  getAccountCapabilities(userId: string): Promise<AccountCapabilities>;
  getAccountCapabilitiesForWrite(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<AccountCapabilities>;
}

export const ACCOUNT_CAPABILITIES_READER = Symbol('ACCOUNT_CAPABILITIES_READER');
