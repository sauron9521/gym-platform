import { beforeEach, describe, expect, it, vi } from 'vitest';
import { workoutDetailsQueryOptions } from '@features/workouts/api/workout-details-query';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@shared/api/client', () => ({ webApi: { GET: get } }));

const id = 'workout-a';
const data = { id, exercises: [] };
async function read(signal: AbortSignal) {
  const options = workoutDetailsQueryOptions(id);
  const queryFn = options.queryFn;
  if (typeof queryFn !== 'function') throw new Error('Expected detail query');
  return queryFn({
    signal,
    queryKey: options.queryKey,
    client: undefined as never,
    meta: undefined,
  });
}
beforeEach(() => get.mockReset());

describe('versioned web workout details', () => {
  it.each([200, 404])('prefers v1 and allows legacy only on 404 (%i)', async (status) => {
    const { signal } = new AbortController();
    const options = { signal, params: { path: { id } } };
    if (status === 404) get.mockResolvedValueOnce({ response: { status } });
    get.mockResolvedValueOnce({ response: { status: 200 }, data });
    await expect(read(signal)).resolves.toEqual(data);
    expect(get.mock.calls).toEqual(
      status === 404
        ? [
            ['/v1/workouts/{id}', options],
            ['/workouts/{id}', options],
          ]
        : [['/v1/workouts/{id}', options]],
    );
  });
  it.each([401, 403, 429, 503])('does not fall back on HTTP %i', async (status) => {
    get.mockResolvedValueOnce({ response: { status } });
    await expect(read(new AbortController().signal)).rejects.toMatchObject({ status });
    expect(get).toHaveBeenCalledOnce();
  });
  it('preserves a final 404 and does not loop', async () => {
    get.mockResolvedValue({ response: { status: 404 } });
    await expect(read(new AbortController().signal)).rejects.toMatchObject({ status: 404 });
    expect(get).toHaveBeenCalledTimes(2);
  });
  it('does not fall back after abort', async () => {
    const controller = new AbortController();
    get.mockImplementationOnce(async () => {
      controller.abort();
      return { response: { status: 404 } };
    });
    await expect(read(controller.signal)).rejects.toThrow();
    expect(get).toHaveBeenCalledOnce();
  });
});
