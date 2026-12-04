import { readCompatibleFetchRoute } from '@ovranto/api-client';

import { getAdminApiOrigin, readConfiguredApiOrigin } from './upstream.mjs';

export type AdminSession =
  | { kind: 'admin'; id: string }
  | { kind: 'unauthenticated' }
  | { kind: 'forbidden' }
  | { kind: 'unavailable' };

/**
 * Verify a live admin-purpose cookie with NestJS on every request.
 * Ordinary login cookies cannot open the Admin Web workspace. This is not a public client-side feature flag.
 */
export async function readAdminSession(
  cookieHeader: string,
  configured?: string,
  send: typeof fetch = fetch,
): Promise<AdminSession> {
  if (!cookieHeader) return { kind: 'unauthenticated' };
  try {
    const resolved = configured ?? readConfiguredApiOrigin();
    if (!resolved?.trim()) return { kind: 'unavailable' };
    const origin = getAdminApiOrigin(resolved);

    const path = '/v1/auth/admin-session';
    const signal = AbortSignal.timeout(5000);
    const response = await readCompatibleFetchRoute(path, signal, (versioned) =>
      send(origin + (versioned ? path : '/auth/admin-session'), {
        headers: { cookie: cookieHeader, accept: 'application/json' },
        cache: 'no-store',
        redirect: 'error',
        signal,
      }),
    );

    if (response.status === 401) return { kind: 'unauthenticated' };
    if (response.status === 403) return { kind: 'forbidden' };
    if (response.status !== 200) return { kind: 'unavailable' };

    const body: unknown = await response.json();
    if (!body || typeof body !== 'object') return { kind: 'unavailable' };

    const user = body as Record<string, unknown>;
    if (typeof user.id !== 'string' || !user.id.trim() || typeof user.role !== 'string') {
      return { kind: 'unavailable' };
    }
    if (user.role !== 'ADMIN') return { kind: 'forbidden' };

    return { kind: 'admin', id: user.id };
  } catch {
    return { kind: 'unavailable' };
  }
}
