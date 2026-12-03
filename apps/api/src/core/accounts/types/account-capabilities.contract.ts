import type { Prisma } from '#prisma/client';
import type { AccountCapabilities } from '../policies/account-capabilities.policy.js';

/** Injected account capability reads; write checks must reuse the caller's transaction. */
export interface AccountCapabilitiesReader {
  getAccountCapabilities(userId: string): Promise<AccountCapabilities>;
  getAccountCapabilitiesForWrite(
    tx: Prisma.TransactionClient,
    userId: string,
    lockMode?: 'skip-locked',
  ): Promise<AccountCapabilities>;
}

/** Extended read contract for callers that must treat a missing account as denied. */
export interface AccountCapabilityChecks extends AccountCapabilitiesReader {
  hasTrainerCapability(userId: string): Promise<boolean>;
}

/** Checks trainer approval while holding the caller's transaction locks. */
export interface TrainerCapabilityWriteCheck {
  assertTrainerCapabilityForWrite(tx: Prisma.TransactionClient, userId: string): Promise<void>;
}

export const ACCOUNT_CAPABILITIES_READER = Symbol('ACCOUNT_CAPABILITIES_READER');
