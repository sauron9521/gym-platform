import { renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useExerciseFilters } from '@/features/exercises/model/exercises-query';

const { get, signOut, useQuery } = vi.hoisted(() => ({
  get: vi.fn(),
  signOut: vi.fn(),
  useQuery:
    vi.fn<
      (options: {
        queryKey: readonly unknown[];
        queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
      }) => void
    >(),
}));

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery,
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ account: { id: 'athlete' }, getApi: () => ({ GET: get }), signOut }),
}));

async function readTaxonomy(resource: string, signal: AbortSignal) {
  const { unmount } = await renderHook(useExerciseFilters);
  await unmount();
  const options = useQuery.mock.calls.find(([query]) => query.queryKey.at(-1) === resource)?.[0];
  if (!options) throw new Error('Expected a taxonomy query for ' + resource);
  return options.queryFn({ signal });
}

beforeEach(() => {
  get.mockReset();
  signOut.mockReset();
  useQuery.mockClear();
});

describe.each([
  {
    resource: 'muscle-groups',
    data: [{ id: 'chest-id', name: 'Chest', slug: 'chest' }],
    error: 'Не вдалося завантажити групи м’язів.',
  },
  {
    resource: 'equipment',
    data: [{ id: 'barbell-id', name: 'Barbell', slug: 'barbell' }],
    error: 'Не вдалося завантажити обладнання.',
  },
])('$resource taxonomy', ({ resource, data, error }) => {
  const versionedPath = `/v1/exercises/${resource}`;
  const legacyPath = `/exercises/${resource}`;
  const success = { response: { status: 200 }, data };

  it('uses the versioned route when it is available', async () => {
    const { signal } = new AbortController();
    get.mockResolvedValueOnce(success);
    await expect(readTaxonomy(resource, signal)).resolves.toEqual(data);
    expect(get.mock.calls).toEqual([[versionedPath, { signal }]]);
  });

  it('uses the legacy route on a 404 from an older API', async () => {
    const { signal } = new AbortController();
    get.mockResolvedValueOnce({ response: { status: 404 } }).mockResolvedValueOnce(success);
    await expect(readTaxonomy(resource, signal)).resolves.toEqual(data);
    expect(get.mock.calls).toEqual([
      [versionedPath, { signal }],
      [legacyPath, { signal }],
    ]);
  });

  it.each([versionedPath, legacyPath])('signs out on a 401 from %s', async (path) => {
    const { signal } = new AbortController();
    if (path === legacyPath) get.mockResolvedValueOnce({ response: { status: 404 } });
    get.mockResolvedValueOnce({ response: { status: 401 } });

    await expect(readTaxonomy(resource, signal)).rejects.toThrow('Сесію завершено.');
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
    await expect(readTaxonomy(resource, signal)).rejects.toThrow(error);
    expect(get.mock.calls).toEqual([[versionedPath, { signal }]]);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('does not fall back if the query is cancelled before the 404 arrives', async () => {
    const controller = new AbortController();
    get.mockImplementationOnce(async () => {
      controller.abort();
      return { response: { status: 404 } };
    });

    await expect(readTaxonomy(resource, controller.signal)).rejects.toThrow(error);
    expect(get.mock.calls).toEqual([[versionedPath, { signal: controller.signal }]]);
  });
});
