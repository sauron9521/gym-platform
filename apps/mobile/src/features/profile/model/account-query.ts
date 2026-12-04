import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth';
import {
  isSessionExpired,
  mobileReadError,
  MobileSessionExpiredError,
  shouldRetryMobileRead,
} from '@/shared/api/api-error-policy';
import { readMobileAccount } from '@/shared/api/account-reads';
import { accountQueryKeys } from '@/shared/api/query-client';

/** Typed GET /v1/users/me, scoped per account and skipped for signed-out users. */
export function useAccountQuery() {
  const { account, getScopedApi, signOut } = useAuth();

  return useQuery({
    queryKey: accountQueryKeys.me(account?.id ?? 'signed-out'),
    enabled: Boolean(account),
    initialData: account ?? undefined,
    queryFn: async ({ signal }) => {
      const isCurrent = () => !signal.aborted;
      const api = getScopedApi(isCurrent);
      if (!api) throw new Error('Не налаштовано адресу API.');

      const response = await readMobileAccount(api, isCurrent, signal);
      if (!isCurrent()) {
        const error = new Error('Account read cancelled');
        error.name = 'AbortError';
        throw error;
      }
      if (isSessionExpired(response.response.status)) {
        // Only an actual 401 ends the session. Network/5xx errors preserve credentials.
        await signOut();
        throw new MobileSessionExpiredError('Термін сесії минув. Увійдіть повторно.');
      }
      if (response.response.status !== 200 || !response.data) {
        throw mobileReadError(response.response.status, 'Не вдалося завантажити профіль.');
      }

      return response.data;
    },
    retry: shouldRetryMobileRead,
  });
}
