import { describe, expect, it, vi } from 'vitest';
import {
  classifyHttpFailure,
  parseRetryAfterSeconds,
  readCompatibleApiRoute,
  readCompatibleFetchRoute,
} from '../src/errors';

describe('stable API failure categories', () => {
  it.each([
    [null, 'network'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'not-found'],
    [409, 'conflict'],
    [400, 'validation'],
    [422, 'validation'],
    [429, 'throttled'],
    [500, 'server'],
    [503, 'server'],
    [418, 'unknown'],
    [204, 'unknown'],
    [599, 'server'],
    [600, 'unknown'],
    [0, 'unknown'],
    [-1, 'unknown'],
    [NaN, 'unknown'],
    [Infinity, 'unknown'],
    [429.5, 'unknown'],
  ])('maps %s to %s without leaking a server message', (status, kind) => {
    expect(classifyHttpFailure(status)).toBe(kind);
  });
});

describe('Retry-After', () => {
  it('reads seconds and caps extreme delays', () => {
    expect(parseRetryAfterSeconds('45')).toBe(45);
    expect(parseRetryAfterSeconds('0')).toBe(0);
    expect(parseRetryAfterSeconds(' 15 ')).toBe(15);
    expect(parseRetryAfterSeconds('9999999')).toBe(86_400);
    expect(parseRetryAfterSeconds('10000000000000000000000000')).toBe(null);
  });

  it('reads HTTP dates with a caller-supplied clock', () => {
    const now = Date.parse('2026-11-18T00:00:00.000Z');
    expect(parseRetryAfterSeconds('Wed, 18 Nov 2026 00:00:35 GMT', now)).toBe(35);
    expect(parseRetryAfterSeconds('Tue, 17 Nov 2026 00:00:35 GMT', now)).toBe(null);
    expect(parseRetryAfterSeconds('Thu, 19 Nov 2026 00:00:00 GMT', now)).toBe(86_400);
    expect(parseRetryAfterSeconds('Wed, 18 Nov 2026 00:00:01 GMT', now + 100)).toBe(1);
  });

  it('ignores absent, malformed and negative delays', () => {
    expect(parseRetryAfterSeconds(null)).toBe(null);
    expect(parseRetryAfterSeconds('-10')).toBe(null);
    expect(parseRetryAfterSeconds('not a date')).toBe(null);
    expect(parseRetryAfterSeconds('1.5')).toBe(null);
    expect(parseRetryAfterSeconds('1e3')).toBe(null);
    expect(parseRetryAfterSeconds('+5')).toBe(null);
    expect(parseRetryAfterSeconds('2026-11-18T00:00:35Z')).toBe(null);
    expect(
      parseRetryAfterSeconds('Tue, 18 Nov 2026 00:00:35 GMT', Date.parse('2026-11-18T00:00:00Z')),
    ).toBe(null);
    expect(
      parseRetryAfterSeconds('Wed, 31 Nov 2026 00:00:35 GMT', Date.parse('2026-11-18T00:00:00Z')),
    ).toBe(null);
    expect(parseRetryAfterSeconds('Wed, 18 Nov 2026 00:00:35 UTC')).toBe(null);
    expect(parseRetryAfterSeconds('x'.repeat(129))).toBe(null);
    expect(parseRetryAfterSeconds('Wed, 18 Nov 2026 00:00:35 GMT', NaN)).toBe(null);
  });
});

describe('versioned read compatibility', () => {
  const path = '/v1/admin/notifications';
  const missing = {
    response: { status: 404 },
    error: { message: 'Cannot GET ' + path + '?limit=20' },
  };

  it('uses one legacy read when the older API reports a missing URI with its query string', async () => {
    const legacy = { response: { status: 200 }, data: { data: [], nextCursor: null } };
    const read = vi.fn().mockResolvedValueOnce(missing).mockResolvedValueOnce(legacy);
    await expect(readCompatibleApiRoute(path, new AbortController().signal, read)).resolves.toBe(
      legacy,
    );
    expect(read.mock.calls).toEqual([[true], [false]]);
  });

  it.each([
    { response: { status: 404 }, error: { message: 'Notification not found' } },
    { response: { status: 404 }, error: { message: 'Cannot GET /v1/notifications' } },
    { response: { status: 401 } },
    { response: { status: 403 } },
    { response: { status: 429 } },
  ])('preserves the original response without fallback: %j', async (result) => {
    const read = vi.fn().mockResolvedValue(result);
    await expect(readCompatibleApiRoute(path, new AbortController().signal, read)).resolves.toBe(
      result,
    );
    expect(read.mock.calls).toEqual([[true]]);
  });

  it('does not start a legacy request after the read is aborted', async () => {
    const controller = new AbortController();
    const read = vi.fn(async () => {
      controller.abort();
      return missing;
    });
    await expect(readCompatibleApiRoute(path, controller.signal, read)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(read.mock.calls).toEqual([[true]]);
  });
});

describe('fetch-based read compatibility', () => {
  const path = '/v1/users/me';
  it('returns the legacy response when the versioned GET is unregistered', async () => {
    const legacy = Response.json({ id: 'account' });
    const read = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ message: 'Cannot GET ' + path }, { status: 404 }))
      .mockResolvedValueOnce(legacy);

    await expect(readCompatibleFetchRoute(path, undefined, read)).resolves.toBe(legacy);
    expect(read.mock.calls).toEqual([[true], [false]]);
  });

  it.each(['{"message":"Account not found"}', '<html>Not found</html>'])(
    'preserves an unrelated 404 and its response body: %s',
    async (body) => {
      const response = new Response(body, { status: 404 });
      const read = vi.fn().mockResolvedValue(response);

      await expect(readCompatibleFetchRoute(path, undefined, read)).resolves.toBe(response);
      await expect(response.text()).resolves.toBe(body);
      expect(read).toHaveBeenCalledExactlyOnceWith(true);
    },
  );
});
