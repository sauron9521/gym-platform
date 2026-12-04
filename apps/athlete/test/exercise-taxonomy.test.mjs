import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, vi } from 'vitest';

import { getTaxonomyErrorMessage } from '../src/features/exercises/lib/exercise-taxonomy.ts';

import {
  exerciseTaxonomyQueryOptions,
  ExerciseTaxonomyRequestError,
} from '../src/features/exercises/api/exercise-taxonomy-query.ts';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../src/shared/api/client.ts', () => ({ webApi: { GET: get } }));

const musclePath = '/v1/exercises/muscle-groups';
const legacyMusclePath = '/exercises/muscle-groups';
const equipmentPath = '/v1/exercises/equipment';
const legacyEquipmentPath = '/exercises/equipment';
const muscleGroups = [{ id: 'chest-id', slug: 'chest', name: 'Chest' }];

function runTaxonomyQuery(signal) {
  return exerciseTaxonomyQueryOptions().queryFn({ signal });
}

async function source(path) {
  return readFile(new URL(path, import.meta.url), 'utf8');
}

test('taxonomy errors are safe and rate limits offer a useful retry message', () => {
  assert.equal(getTaxonomyErrorMessage(), getTaxonomyErrorMessage(500));
  assert.notEqual(getTaxonomyErrorMessage(429), getTaxonomyErrorMessage(500));
});

test('taxonomy uses one cancellable shared query with safe retry and 401 redirect', async () => {
  const hook = await source('../src/features/exercises/ui/use-exercise-taxonomy.ts');
  const api = await source('../src/features/exercises/api/exercise-taxonomy-query.ts');

  assert.match(api, /Promise.all/);
  assert.match(api, /signal/);
  assert.match(api, /staleTime: 5 \* 60_000/);
  assert.match(api, /queryKey: exerciseQueryKeys.taxonomy\(\)/);
  assert.match(api, /ExerciseTaxonomyRequestError/);
  assert.match(api, /muscles.response.status === 401 \|\| equipment.response.status === 401/);

  assert.match(hook, /useQuery\(exerciseTaxonomyQueryOptions\(\)\)/);
  assert.match(hook, /query.refetch\(\)/);
  assert.match(hook, /queryClient.clear\(\)/);
  assert.match(hook, /router.replace\('\/login'\)/);
  assert.doesNotMatch(hook + api, /localStorage|sessionStorage/);
});

const equipment = [{ id: 'barbell-id', slug: 'barbell', name: 'Barbell' }];

test.each(
  [[], [musclePath], [equipmentPath], [musclePath, equipmentPath]].map((missing) => ({ missing })),
)('falls back for each missing v1 taxonomy route: $missing', async ({ missing }) => {
  get.mockReset().mockImplementation(async (path) => {
    if (missing.includes(path)) return { response: { status: 404 } };
    return {
      response: { status: 200 },
      data: path.endsWith('/equipment') ? equipment : muscleGroups,
    };
  });
  const { signal } = new AbortController();

  assert.deepEqual(await runTaxonomyQuery(signal), { muscleGroups, equipment });
  const expected = [
    [musclePath, { signal }],
    [equipmentPath, { signal }],
  ];
  if (missing.includes(musclePath)) expected.push([legacyMusclePath, { signal }]);
  if (missing.includes(equipmentPath)) expected.push([legacyEquipmentPath, { signal }]);
  assert.deepEqual(get.mock.calls, expected);
});

test.each(
  [musclePath, equipmentPath].flatMap((route) =>
    [401, 429, 500].map((status) => ({ route, status })),
  ),
)(
  'preserves HTTP $status from $route without retrying against the legacy API',
  async ({ route, status }) => {
    get
      .mockReset()
      .mockImplementation(async (path) =>
        path === route
          ? { response: { status } }
          : { response: { status: 200 }, data: muscleGroups },
      );
    const { signal } = new AbortController();

    await assert.rejects(runTaxonomyQuery(signal), {
      name: ExerciseTaxonomyRequestError.name,
      status,
    });
    assert.deepEqual(get.mock.calls, [
      [musclePath, { signal }],
      [equipmentPath, { signal }],
    ]);
  },
);

test.each([musclePath, equipmentPath])(
  'does not start a legacy request after cancelling %s',
  async (route) => {
    const controller = new AbortController();
    get.mockReset().mockImplementation(async (path) => {
      if (path === route) {
        controller.abort();
        return { response: { status: 404 } };
      }
      return { response: { status: 200 }, data: muscleGroups };
    });

    await assert.rejects(runTaxonomyQuery(controller.signal), { status: 404 });
    assert.deepEqual(
      get.mock.calls.map(([path]) => path),
      [musclePath, equipmentPath],
    );
  },
);

test('create and edit forms use API-backed choices and disable submission on errors', async () => {
  for (const path of [
    '../src/features/exercises/ui/create-exercise-form.tsx',
    '../src/features/exercises/ui/edit-exercise-form.tsx',
  ]) {
    const ui = await source(path);
    assert.match(ui, /useExerciseTaxonomy/);
    assert.match(ui, /taxonomy.kind === 'ready'/);
    assert.match(ui, /retryTaxonomy/);
    assert.match(ui, /muscleOptions.map/);
    assert.match(ui, /equipmentOptions.map/);
    assert.doesNotMatch(ui, /MUSCLE_OPTIONS|EQUIPMENT_OPTIONS/);
  }
  const schema = await source('../src/features/exercises/lib/create-exercise.ts');
  assert.doesNotMatch(schema, /MUSCLE_OPTIONS|EQUIPMENT_OPTIONS/);
  assert.match(schema, /М’язові групи не повинні повторюватися/);
});

test('catalog uses dropdowns from live taxonomy rather than editable slug strings', async () => {
  const ui = await source('../src/features/exercises/ui/exercise-catalog.tsx');
  assert.match(ui, /useExerciseTaxonomy/);
  assert.match(ui, /taxonomy.muscleGroups.map/);
  assert.match(ui, /taxonomy.equipment.map/);
  assert.match(ui, /value=\{item.slug\}/);
  assert.match(ui, /retryTaxonomy/);
  assert.doesNotMatch(ui, /placeholder="Наприклад: chest"/);
  assert.doesNotMatch(ui, /placeholder="Наприклад: barbell"/);
});

test('API taxonomy endpoints specify minimal OpenAPI responses', async () => {
  const controller = await source(
    '../../api/src/interfaces/public/exercises/controllers/public-exercises.controller.ts',
  );
  const contracts = await source('../../api/src/infra/openapi/response-contracts.ts');
  assert.match(controller, /@Get\('muscle-groups'\)/);
  assert.match(controller, /@Get\('equipment'\)/);
  assert.match(controller, /exerciseTaxonomyListResponseSchema/);
  assert.match(contracts, /arraySchema\(namedReference\)/);
});
