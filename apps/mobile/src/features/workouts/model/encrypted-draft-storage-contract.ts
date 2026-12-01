import type { OfflineDraftStorage } from './offline-draft-repository';

export interface EncryptedOfflineDraftStorage extends OfflineDraftStorage {
  /** Call only after fresh athlete authorization; finish old-account cleanup first. */
  prepareVerifiedOwner(ownerId: string): Promise<void>;
  /** Cold-start/logout cleanup even when no repository owner is in memory. */
  purgePersistedOwner(): Promise<void>;
}
