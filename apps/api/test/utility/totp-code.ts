import { createHmac } from 'node:crypto';
import { vi } from 'vitest';

/** Test-only RFC 6238 reference generator, independent of the auth library. */
export function codeAt(secret: string, step = Math.floor(Date.now() / 30_000)): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = secret
    .split('')
    .map((character) => alphabet.indexOf(character).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(
    Array.from({ length: Math.floor(bits.length / 8) }, (_, i) =>
      parseInt(bits.slice(i * 8, i * 8 + 8), 2),
    ),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1]! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/**
 * Confirm enrollment against the previous TOTP step, reserving the current
 * step for the challenge. Pin only Date during the real async confirmation:
 * crossing a step boundary must not turn the previous code into a stale one.
 * Database I/O, hashing, and timeout timers remain real.
 */
export async function confirmPreviousTotpStep<T>(
  secret: string,
  confirm: (code: string) => Promise<T>,
): Promise<T> {
  const now = Date.now();
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(now);
    return await confirm(codeAt(secret, Math.floor(now / 30_000) - 1));
  } finally {
    vi.useRealTimers();
  }
}
