import assert from 'node:assert/strict';
import { test } from 'vitest';

import config from '../next.config.ts';
import { getApiUpstreamOrigin, readConfiguredApiOrigin } from '../src/shared/api/upstream.mjs';

test('browser API routes use a fixed same-origin rewrite to the backend', async () => {
  const result = await config.rewrites();
  assert.deepEqual(result, [
    {
      source: '/backend/:path*',
      destination: getApiUpstreamOrigin(readConfiguredApiOrigin()) + '/:path*',
    },
  ]);
});

test('production API origin must be explicit and trusted', () => {
  assert.throws(
    () => getApiUpstreamOrigin(undefined, { requireConfigured: true }),
    /must be explicitly configured/,
  );
  assert.throws(
    () => getApiUpstreamOrigin(' ', { requireConfigured: true }),
    /must be explicitly configured/,
  );
  assert.equal(
    getApiUpstreamOrigin('https://api.example.test', { requireConfigured: true }),
    'https://api.example.test',
  );
  assert.throws(
    () => getApiUpstreamOrigin('https://user:password@api.example.test'),
    /must be an HTTP\(S\) origin/,
  );
});
