import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth';
import { accountQueryKeys } from '@/shared/api/query-client';
import { nextExercisePage } from '../lib/exercises-pagination';

export type ExerciseFilters = {
  search: string;
  muscleGroup?: string;
  equipment?: string;
};

class SessionExpiredError extends Error {}

/** Taxonomy reads are independently cached per signed-in user. */
export function useExerciseFilters() {
  const { account, getApi, signOut } = useAuth();
  const scope = [...accountQueryKeys.all, account?.id ?? 'signed-out', 'exercise-filters'];
  const enabled = Boolean(account);
  const retry = (count: number, error: Error) =>
    !(error instanceof SessionExpiredError) && count < 1;

  async function readTaxonomy(
    resource: 'muscle-groups' | 'equipment',
    signal: AbortSignal,
    failureMessage: string,
  ) {
    const api = getApi();
    if (!api) throw new Error('Немає доступу до API.');
    let response = await api.GET(`/v1/exercises/${resource}`, { signal });
    // An adjacent older API release can still serve the unversioned path.
    if (response.response.status === 404 && !signal.aborted) {
      response = await api.GET(`/exercises/${resource}`, { signal });
    }
    if (response.response.status === 401) {
      await signOut();
      throw new SessionExpiredError('Сесію завершено.');
    }
    if (response.response.status !== 200 || !response.data) {
      throw new Error(failureMessage);
    }
    return response.data;
  }

  const muscleGroups = useQuery({
    queryKey: [...scope, 'muscle-groups'],
    enabled,
    queryFn: ({ signal }) =>
      readTaxonomy('muscle-groups', signal, 'Не вдалося завантажити групи м’язів.'),
    retry,
  });
  const equipment = useQuery({
    queryKey: [...scope, 'equipment'],
    enabled,
    queryFn: ({ signal }) =>
      readTaxonomy('equipment', signal, 'Не вдалося завантажити обладнання.'),
    retry,
  });
  return { muscleGroups, equipment };
}

/** Search and taxonomy filters use separate account-scoped infinite-query caches. */
export function useExercisesQuery(filters: ExerciseFilters) {
  const { account, getApi, signOut } = useAuth();
  return useInfiniteQuery({
    queryKey: [
      ...accountQueryKeys.all,
      account?.id ?? 'signed-out',
      'exercises',
      filters.search,
      filters.muscleGroup ?? 'all-muscles',
      filters.equipment ?? 'all-equipment',
    ],
    enabled: Boolean(account),
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => {
      const api = getApi();
      if (!api) throw new Error('Немає доступу до API.');
      const options = {
        params: {
          query: {
            page: pageParam,
            limit: 20,
            search: filters.search || undefined,
            muscleGroup: filters.muscleGroup,
            equipment: filters.equipment,
          },
        },
        signal,
      };
      let result = await api.GET('/v1/exercises', options);
      if (result.response.status === 404 && !signal.aborted) {
        result = await api.GET('/exercises', options);
      }
      const response = result;
      if (response.response.status === 401) {
        await signOut();
        throw new SessionExpiredError('Сесію завершено.');
      }
      if (response.response.status !== 200 || !response.data) {
        throw new Error('Не вдалося завантажити вправи.');
      }
      return response.data;
    },
    getNextPageParam: (page, _pages, lastPageParam) =>
      nextExercisePage(page.meta.totalPages, lastPageParam),
    retry: (count, error) => !(error instanceof SessionExpiredError) && count < 1,
  });
}
