import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, vi } from 'vitest';

import { getMessages } from '@ovranto/i18n';

import {
  EXERCISE_TYPES,
  getExerciseDetailsErrorMessage,
  getExerciseErrorKey,
  getExerciseErrorMessage,
  getExercisePageCount,
  getExerciseSourceLabel,
  getExerciseTypeLabel,
} from '../src/features/exercises/lib/exercise-catalog.ts';

import { exerciseDetailsQueryOptions } from '../src/features/exercises/api/exercise-details-query.ts';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../src/shared/api/client.ts', () => ({ webApi: { GET: get } }));

const exerciseId = '00000000-0000-4000-8000-000000000001';
const versionedDetail = '/v1/exercises/{id}';
const legacyDetail = '/exercises/{id}';
const missingRoute = { message: 'Cannot GET /v1/exercises/' + exerciseId };

test('exercise details fall back only when the old API reports the versioned route missing', async () => {
  const { signal } = new AbortController();
  const exercise = { id: exerciseId, isArchived: false };
  get
    .mockReset()
    .mockResolvedValueOnce({ response: { status: 404 }, error: missingRoute })
    .mockResolvedValueOnce({ response: { status: 200 }, data: exercise });

  assert.deepEqual(await exerciseDetailsQueryOptions(exerciseId).queryFn({ signal }), exercise);
  const options = { signal, params: { path: { id: exerciseId } } };
  assert.deepEqual(get.mock.calls, [
    [versionedDetail, options],
    [legacyDetail, options],
  ]);
});

test.each([
  { status: 404, error: { message: 'Exercise not found' } },
  { status: 404, error: 'Not Found' },
  { status: 401, error: { message: 'Unauthorized' } },
  { status: 429, error: { message: 'Too Many Requests' } },
])('exercise details preserve HTTP $status without a legacy request', async ({ status, error }) => {
  const { signal } = new AbortController();
  get.mockReset().mockResolvedValueOnce({ response: { status }, error });

  await assert.rejects(exerciseDetailsQueryOptions(exerciseId).queryFn({ signal }), { status });
  assert.deepEqual(get.mock.calls, [
    [versionedDetail, { signal, params: { path: { id: exerciseId } } }],
  ]);
});

test('exercise details do not fall back after cancellation', async () => {
  const controller = new AbortController();
  get.mockReset().mockImplementationOnce(async () => {
    controller.abort();
    return { response: { status: 404 }, error: missingRoute };
  });

  await assert.rejects(
    exerciseDetailsQueryOptions(exerciseId).queryFn({ signal: controller.signal }),
    { status: 404 },
  );
  assert.equal(get.mock.calls.length, 1);
});

test('exercise filters cover all supported API exercise types', () => {
  assert.deepEqual(
    EXERCISE_TYPES.map((option) => option.value),
    ['ALL', 'STRENGTH', 'CARDIO', 'MOBILITY', 'PLYOMETRIC', 'OTHER'],
  );
  assert.equal(getExerciseTypeLabel('STRENGTH'), 'Силова');
  assert.equal(getExerciseTypeLabel('MOBILITY'), 'Мобільність');
});

test('exercise source labels distinguish public, private and trainer library', () => {
  assert.equal(getExerciseSourceLabel('GLOBAL'), 'Загальна бібліотека');
  assert.match(getExerciseSourceLabel('ATHLETE_CUSTOM'), /Власна/);
  assert.match(getExerciseSourceLabel('TRAINER_CUSTOM'), /тренера/);
});

test('catalog pagination normalizes invalid metadata without inventing pages', () => {
  assert.equal(getExercisePageCount(0), 1);
  assert.equal(getExercisePageCount(-2), 1);
  assert.equal(getExercisePageCount(Number.NaN), 1);
  assert.equal(getExercisePageCount(2.5), 1);
  assert.equal(getExercisePageCount(8), 8);
});

test('exercise errors avoid exposing backend bodies and preserve access distinctions', () => {
  assert.equal(getExerciseErrorMessage(), getExerciseErrorMessage(500));
  assert.notEqual(getExerciseErrorMessage(429), getExerciseErrorMessage(400));
  assert.equal(getExerciseDetailsErrorMessage(403), getExerciseDetailsErrorMessage(404));
  assert.notEqual(getExerciseDetailsErrorMessage(429), getExerciseDetailsErrorMessage(404));
  for (const [status, key] of [
    [400, 'errorBadRequest'],
    [403, 'errorForbidden'],
    [429, 'errorRateLimited'],
    [503, 'errorDefault'],
    [undefined, 'errorDefault'],
  ]) {
    assert.equal(getExerciseErrorKey(status), key);
    for (const locale of ['en', 'uk']) {
      assert.ok(getMessages(locale).web.exerciseCatalog[key]);
    }
  }
});

test('catalog and detail routes independently guard the user session', async () => {
  for (const path of [
    '../src/app/(protected)/exercises/page.tsx',
    '../src/app/(protected)/exercises/[id]/page.tsx',
  ]) {
    const page = await readFile(new URL(path, import.meta.url), 'utf8');
    assert.match(page, /verifyServerSession/);
    assert.match(page, /session.kind === 'unauthenticated'/);
    assert.match(page, /session.kind === 'forbidden'/);
    assert.match(page, /session.kind === 'unavailable'/);
    assert.match(page, /redirect\('\/login'\)/);
    assert.match(page, /robots: \{ index: false \}/);
  }
});

test('catalog uses TanStack Query with filters, pagination, retries and private-data protection', async () => {
  const catalog = await readFile(
    new URL('../src/features/exercises/ui/exercise-catalog.tsx', import.meta.url),
    'utf8',
  );
  const api = await readFile(
    new URL('../src/features/exercises/api/exercise-list-query.ts', import.meta.url),
    'utf8',
  );

  assert.match(catalog, /useQuery\(/);
  assert.match(catalog, /exerciseListQueryOptions/);
  assert.match(catalog, /setDebouncedSearch/);
  assert.match(catalog, /setTimeout/);
  assert.match(catalog, /clearTimeout/);
  assert.match(catalog, /enabled: !searching/);
  assert.match(catalog, /query\.refetch\(/);
  assert.match(catalog, /router\.replace\('\/login'\)/);
  assert.match(catalog, /queryClient\.clear\(\)/);
  assert.match(catalog, /href=\{/);

  assert.match(api, /webApi\.GET\('\/v1\/exercises'/);
  assert.match(api, /queryOptions\(/);
  assert.match(api, /signal,/);
  assert.match(api, /!exercise\.isArchived/);
  assert.match(api, /data\.meta\.totalPages/);
  for (const field of ['search', 'exerciseType', 'muscleGroup', 'equipment', 'page', 'limit']) {
    assert.ok(api.includes(field));
  }
  assert.doesNotMatch(catalog + api, /localStorage|sessionStorage|dangerouslySetInnerHTML/);
});

test('exercise details use an ID-scoped query, reject inaccessible records and update cache', async () => {
  const details = await readFile(
    new URL('../src/features/exercises/ui/exercise-details.tsx', import.meta.url),
    'utf8',
  );
  const api = await readFile(
    new URL('../src/features/exercises/api/exercise-details-query.ts', import.meta.url),
    'utf8',
  );
  const mutations = await readFile(
    new URL('../src/features/exercises/api/exercise-mutations.ts', import.meta.url),
    'utf8',
  );

  assert.match(details, /useQuery\(exerciseDetailsQueryOptions\(id\)\)/);
  assert.match(details, /query.refetch\(\)/);
  assert.match(details, /ExerciseDetailsRequestError/);
  assert.match(mutations, /queryClient.setQueryData\(queryKey, exercise\)/);
  assert.match(mutations, /exerciseQueryKeys.detail\(exercise.id\)/);
  assert.match(details, /useArchiveExerciseMutation\(id\)/);
  assert.match(details, /queryClient.clear\(\)/);
  assert.match(details, /router.replace\('\/login'\)/);
  assert.match(details, /state.exercise.instructions/);
  assert.match(details, /state.exercise.muscleGroups/);
  assert.match(details, /state.exercise.equipment/);
  assert.match(details, /href="\/workouts\/new"/);

  assert.match(api, /GET\('\/v1\/exercises\/\{id\}'/);
  assert.match(api, /signal/);
  assert.match(api, /response.status !== 200/);
  assert.match(api, /data.isArchived/);
  assert.match(api, /retry: false/);
  assert.doesNotMatch(details + api, /localStorage|sessionStorage|dangerouslySetInnerHTML/);
});

test('protected navigation links to exercise catalog through the responsive shell', async () => {
  const layout = await readFile(
    new URL('../src/app/(protected)/layout.tsx', import.meta.url),
    'utf8',
  );
  const shell = await readFile(
    new URL('../src/widgets/athlete-shell/ui/athlete-shell.tsx', import.meta.url),
    'utf8',
  );
  assert.match(layout, /href: '\/exercises', label: t\('exercises'\)/);
  assert.match(shell, /href=\{link\.href\}/);
  assert.match(shell, /aria-current=\{active \? 'page' : undefined\}/);
});

test('exercise catalog translation keys cover filters, source badges and server states for uk/en', async () => {
  const ui = await readFile(
    new URL('../src/features/exercises/ui/exercise-catalog.tsx', import.meta.url),
    'utf8',
  );
  const page = await readFile(
    new URL('../src/app/(protected)/exercises/page.tsx', import.meta.url),
    'utf8',
  );
  for (const locale of ['en', 'uk']) {
    const t = getMessages(locale).web.exerciseCatalog;
    for (const key of [
      'typeAll',
      'typeStrengthPlural',
      'typeCardio',
      'typeMobility',
      'typePlyometric',
      'typeOtherPlural',
      'typeStrength',
      'typeOther',
      'sourceGlobal',
      'sourceAthlete',
      'sourceTrainer',
      'errorForbidden',
      'errorBadRequest',
      'errorRateLimited',
      'errorDefault',
      'taxonomyError',
      'taxonomyRateLimited',
      'forbiddenTitle',
      'unavailableTitle',
      'pages',
      'back',
      'next',
    ])
      assert.ok(t[key], `missing ${locale}.${key}`);
  }
  assert.match(ui, /useTranslations\('web\.exerciseCatalog'\)/);
  assert.match(ui, /exerciseTypeFilterKeys\[option.value\]/);
  assert.match(ui, /exerciseTypeKeys\[exercise.exerciseType\]/);
  assert.match(ui, /exerciseSourceKeys\[exercise.source\]/);
  assert.match(ui, /\{exercise.name\}/);
  assert.match(ui, /\{exercise.description\}/);
  assert.match(ui, /getExerciseErrorKey/);
  assert.match(page, /getTranslations\('web\.exerciseCatalog'\)/);
  assert.match(page, /robots: \{ index: false \}/);
});
