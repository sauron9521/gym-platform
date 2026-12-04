import { isMissingMobileReadRoute } from './api-error-policy';
import type { createMobileApi } from './client';

type MobileApi = ReturnType<typeof createMobileApi>;

async function readWithFallback<T extends { response: { status: number }; error?: unknown }>(
  path: string,
  isCurrent: () => boolean,
  read: (versioned: boolean) => Promise<T>,
): Promise<T> {
  const result = await read(true);
  if (isMissingMobileReadRoute(result, path) && isCurrent()) return read(false);
  return result;
}

export function readMobileAccount(api: MobileApi, isCurrent: () => boolean, signal?: AbortSignal) {
  return readWithFallback(
    '/v1/users/me',
    () => isCurrent() && !signal?.aborted,
    (versioned) => api.GET(versioned ? '/v1/users/me' : '/users/me', { signal }),
  );
}

export function readMobileAccountCapabilities(api: MobileApi, isCurrent: () => boolean) {
  return readWithFallback('/v1/users/me/capabilities', isCurrent, (versioned) =>
    api.GET(versioned ? '/v1/users/me/capabilities' : '/users/me/capabilities'),
  );
}
