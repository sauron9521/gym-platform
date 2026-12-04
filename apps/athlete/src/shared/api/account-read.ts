import { readCompatibleApiRoute } from '@ovranto/api-client';

import { webApi } from './client';

export function readWebAccount(signal?: AbortSignal) {
  return readCompatibleApiRoute('/v1/users/me', signal, (versioned) =>
    webApi.GET(versioned ? '/v1/users/me' : '/users/me', { signal }),
  );
}
