import { queryOptions } from '@tanstack/react-query';

import { webApi } from '@shared/api/client';

import { getExerciseDetailsErrorMessage } from '../lib/exercise-catalog';
import { exerciseQueryKeys } from '../lib/exercise-query-keys';

export class ExerciseDetailsRequestError extends Error {
  constructor(readonly status?: number) {
    super(getExerciseDetailsErrorMessage(status));
    this.name = 'ExerciseDetailsRequestError';
  }
}

export function exerciseDetailsQueryOptions(id: string) {
  return queryOptions({
    queryKey: exerciseQueryKeys.detail(id),
    queryFn: async ({ signal }) => {
      try {
        const options = { signal, params: { path: { id } } };
        let result = await webApi.GET('/v1/exercises/{id}', options);
        // Older Nest deployments report the missing URI. A resource-level 404 is final.
        const error: unknown = result.error;
        if (
          result.response.status === 404 &&
          !signal.aborted &&
          typeof error === 'object' &&
          error !== null &&
          'message' in error &&
          error.message === `Cannot GET /v1/exercises/${encodeURIComponent(id)}`
        ) {
          result = await webApi.GET('/exercises/{id}', options);
        }

        const { data, response } = result;

        if (response.status !== 200 || !data || data.isArchived) {
          throw new ExerciseDetailsRequestError(data?.isArchived ? 404 : response.status);
        }

        return data;
      } catch (error) {
        if (error instanceof ExerciseDetailsRequestError || signal.aborted) throw error;
        throw new ExerciseDetailsRequestError();
      }
    },
    retry: false,
  });
}
