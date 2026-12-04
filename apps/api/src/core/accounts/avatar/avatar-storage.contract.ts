import type { AvatarExtension } from './avatar-validation.js';

export const AVATAR_STORAGE = Symbol('AVATAR_STORAGE');

export interface AvatarStorage {
  /** Store a new image under a unique key. */
  save(bytes: Buffer, extension: AvatarExtension): Promise<string>;

  /** Read a validated key or report a missing avatar. */
  read(key: string): Promise<Buffer>;

  /** Return at most limit candidate keys older than the cutoff. */
  listOldKeys(before: Date, limit: number): Promise<string[]>;

  /** Delete a validated key. A missing key counts as success. */
  remove(key: string): Promise<void>;
}
