import { renderHook } from '@testing-library/react-native';
import { beforeEach, expect, it, vi } from 'vitest';

import { useExerciseFilters } from '@/features/exercises/model/exercises-query';

const { get, signOut, useQuery } = vi.hoisted(() => ({
  get: vi.fn(),
  signOut: vi.fn(),
  useQuery:
    vi.fn<(options: { queryFn: (context: { signal: AbortSignal }) => Promise<unknown> }) => void>(),
}));

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery,
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ account: { id: 'athlete' }, getApi: () => ({ GET: get }), signOut }),
}));

const versionedPath = '/v1/exercises/muscle-groups';
const legacyPath = '/exercises/muscle-groups';
const muscleGroups = [{ id: 'chest-id', name: 'Chest', slug: 'chest' }];
const success = { response: { status: 200 }, data: muscleGroups };

async function readMuscleGroups(signal: AbortSignal) {
  const { unmount } = await renderHook(useExerciseFilters);
  await unmount();
  const options = useQuery.mock.calls[0]?.[0];
  if (!options) throw new Error('Expected a muscle group query.');
  return options.queryFn({ signal });
}

beforeEach(() => {
  get.mockReset();
  signOut.mockReset();
  useQuery.mockClear();
});

it('uses the versioned muscle group route when it is available', async () => {
  const { signal } = new AbortController();
  get.mockResolvedValueOnce(success);
  await expect(readMuscleGroups(signal)).resolves.toEqual(muscleGroups);
  expect(get.mock.calls).toEqual([[versionedPath, { signal }]]);
});

it('uses the legacy route on a 404 from an older API', async () => {
  const { signal } = new AbortController();
  get.mockResolvedValueOnce({ response: { status: 404 } }).mockResolvedValueOnce(success);
  await expect(readMuscleGroups(signal)).resolves.toEqual(muscleGroups);
  expect(get.mock.calls).toEqual([
    [versionedPath, { signal }],
    [legacyPath, { signal }],
  ]);
});

it.each([versionedPath, legacyPath])('signs out on a 401 from %s', async (path) => {
  const { signal } = new AbortController();
  if (path === legacyPath) get.mockResolvedValueOnce({ response: { status: 404 } });
  get.mockResolvedValueOnce({ response: { status: 401 } });

  await expect(readMuscleGroups(signal)).rejects.toThrow('Сесію завершено.');
  expect(signOut).toHaveBeenCalledOnce();
  expect(get.mock.calls).toEqual(
    path === legacyPath
      ? [
          [versionedPath, { signal }],
          [legacyPath, { signal }],
        ]
      : [[versionedPath, { signal }]],
  );
});

it.each([429, 500])('does not fall back on HTTP %i', async (status) => {
  const { signal } = new AbortController();
  get.mockResolvedValueOnce({ response: { status } });
  await expect(readMuscleGroups(signal)).rejects.toThrow('Не вдалося завантажити групи м’язів.');
  expect(get.mock.calls).toEqual([[versionedPath, { signal }]]);
  expect(signOut).not.toHaveBeenCalled();
});

it('does not fall back if the query is cancelled before the 404 arrives', async () => {
  const controller = new AbortController();
  get.mockImplementationOnce(async () => {
    controller.abort();
    return { response: { status: 404 } };
  });

  await expect(readMuscleGroups(controller.signal)).rejects.toThrow(
    'Не вдалося завантажити групи м’язів.',
  );
  expect(get.mock.calls).toEqual([[versionedPath, { signal: controller.signal }]]);
});
