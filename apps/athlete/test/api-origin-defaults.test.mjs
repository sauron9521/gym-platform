import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import config from '../next.config.ts';
import { verifyServerSession, verifyServerCapability } from '../src/shared/api/server-session.ts';

test('canonical and legacy env aliases drive both rewrite and default server requests', async () => {
  try {
    for (const [canonical, legacy] of [
      ['https://api.test', undefined],
      [undefined, 'https://api.test'],
    ]) {
      vi.stubEnv('OVRANTO_API_INTERNAL_URL', canonical);
      vi.stubEnv('GYM_API_INTERNAL_URL', legacy);
      assert.deepEqual(await config.rewrites(), [
        { source: '/backend/:path*', destination: 'https://api.test/:path*' },
      ]);
      const send = vi.fn(async (url, init) => {
        assert.equal(url, 'https://api.test/v1/users/me');
        assert.equal(init.headers.cookie, 'sid=fixture');
        return new Response(null, { status: 401 });
      });
      assert.deepEqual(await verifyServerSession('sid=fixture', undefined, send), {
        kind: 'unauthenticated',
      });
      assert.equal(send.mock.calls.length, 1);
    }
    vi.stubEnv('OVRANTO_API_INTERNAL_URL', 'https://wrong.test');
    const send = vi.fn();
    await assert.rejects(config.rewrites(), /disagree/);
    assert.deepEqual(await verifyServerSession('sid=fixture', undefined, send), {
      kind: 'unavailable',
    });
    assert.deepEqual(await verifyServerCapability('sid=fixture', 'athlete', undefined, send), {
      kind: 'unavailable',
    });
    assert.equal(send.mock.calls.length, 0);
  } finally {
    vi.unstubAllEnvs();
  }
});
