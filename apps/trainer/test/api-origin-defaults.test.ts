import { expect, test, vi } from 'vitest';
import config from '../next.config.js';
import { verifyTrainerAccess } from '../src/shared/api/server-capability.js';
import { loadTrainerClients } from '../src/shared/api/trainer-clients.js';

test('canonical and legacy origins drive rewrite and default Trainer transport', async () => {
  try {
    for (const [canonical, legacy] of [
      ['https://api.test', undefined],
      [undefined, 'https://api.test'],
    ]) {
      vi.stubEnv('OVRANTO_API_INTERNAL_URL', canonical);
      vi.stubEnv('GYM_API_INTERNAL_URL', legacy);
      expect(await config.rewrites?.()).toEqual([
        { source: '/backend/:path*', destination: 'https://api.test/:path*' },
      ]);
      const send = vi.fn<typeof fetch>(async (url, init) => {
        expect(url).toBe('https://api.test/v1/users/me/capabilities');
        expect(init?.headers).toMatchObject({ cookie: 'sid=fixture' });
        return new Response(null, { status: 401 });
      });
      expect(await verifyTrainerAccess('sid=fixture', undefined, send)).toEqual({
        kind: 'unauthenticated',
      });
      expect(send).toHaveBeenCalledTimes(1);
    }
    vi.stubEnv('OVRANTO_API_INTERNAL_URL', 'https://wrong.test');
    const send = vi.fn<typeof fetch>();
    await expect(config.rewrites?.()).rejects.toThrow(/disagree/);
    expect(await verifyTrainerAccess('sid=fixture', undefined, send)).toEqual({
      kind: 'unavailable',
    });
    expect(await loadTrainerClients('sid=fixture', 1, undefined, send)).toEqual({
      kind: 'unavailable',
    });
    expect(send).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
