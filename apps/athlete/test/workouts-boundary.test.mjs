import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

const bin = fileURLToPath(
  new URL('../../../node_modules/dependency-cruiser/bin/dependency-cruiser.mjs', import.meta.url),
);
const config = fileURLToPath(
  new URL('../.dependency-cruiser.workouts-shadow.mjs', import.meta.url),
);
const rule = 'athlete-workouts-public-entrypoint';

test('Workouts shadow rule reports resolved deep imports and allows its public API', () => {
  const root = mkdtempSync(join(tmpdir(), 'ovranto-workouts-boundary-'));
  const app = 'apps/athlete';
  const feature = app + '/src/features/workouts';
  const consumers = app + '/src/widgets/dashboard';
  const target = feature + '/api/query.ts';
  const entrypoint = feature + '/index.ts';
  const clientEntrypoint = feature + '/client.ts';
  const createEntrypoint = feature + '/create.ts';
  const detailsEntrypoint = feature + '/details.ts';
  const calendarEntrypoint = feature + '/calendar.ts';
  const files = {
    [app + '/tsconfig.json']: JSON.stringify({
      compilerOptions: {
        paths: { '@/*': ['./src/*'], '@features/*': ['./src/features/*'] },
      },
    }),
    [target]: 'export const query = 1; export type Query = number;',
    [entrypoint]: "export { query } from './api/query'; export type { Query } from './api/query';",
    [clientEntrypoint]: "'use client'; export { query } from './api/query';",
    [createEntrypoint]: "export { query } from './api/query';",
    [detailsEntrypoint]: "export { query } from './api/query';",
    [calendarEntrypoint]: "export { query } from './api/query';",
    [consumers + '/public-calendar.ts']: "export { query } from '@features/workouts/calendar';",
    [consumers + '/public-create.ts']: "export { query } from '@features/workouts/create';",
    [consumers + '/public-details.ts']: "export { query } from '@features/workouts/details';",
    [feature + '/ui/inside.ts']: "export { query } from '../api/query';",
    [consumers + '/public.ts']:
      "import { query } from '@features/workouts'; export const result = query;",
    [consumers + '/public-type.ts']: "export type { Query } from '../../features/workouts';",
    [consumers + '/public-client.ts']:
      "import { query } from '@features/workouts/client'; export const result = query;",
    [consumers + '/private-alias.ts']:
      "import { query } from '@features/workouts/api/query'; export const result = query;",
    [consumers + '/private-relative.ts']:
      "export { query } from '../../features/workouts/api/query';",
    [feature + '/internal.ts']: "export { query } from './api/query';",
    [consumers + '/private-root.ts']: "export { query } from '@features/workouts/internal';",
    [consumers + '/private-type.ts']:
      "import type { Query } from '@/features/workouts/api/query'; export type Result = Query;",
  };

  try {
    for (const [path, content] of Object.entries(files)) {
      const destination = join(root, path);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, content);
    }

    const result = spawnSync(
      process.execPath,
      [bin, '--config', config, '--output-type', 'json', app + '/src'],
      { cwd: root, encoding: 'utf8', timeout: 20_000 },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const { modules, summary } = JSON.parse(result.stdout);
    const resolvedImports = new Map(
      modules.flatMap(({ source, dependencies }) => dependencies.map((edge) => [source, edge])),
    );
    for (const [source, expected] of [
      [consumers + '/public.ts', entrypoint],
      [consumers + '/public-type.ts', entrypoint],
      [consumers + '/public-client.ts', clientEntrypoint],
      [consumers + '/public-create.ts', createEntrypoint],
      [consumers + '/public-details.ts', detailsEntrypoint],
      [consumers + '/public-calendar.ts', calendarEntrypoint],
      [feature + '/ui/inside.ts', target],
    ]) {
      assert.equal(resolvedImports.get(source)?.resolved, expected, source);
    }
    assert.ok(
      resolvedImports.get(consumers + '/private-type.ts')?.dependencyTypes.includes('type-only'),
    );
    assert.deepEqual(
      summary.violations
        .map(({ from, to, rule: { name, severity } }) => [from, to, name, severity])
        .sort(),
      [
        ['private-alias.ts', target],
        ['private-relative.ts', target],
        ['private-root.ts', feature + '/internal.ts'],
        ['private-type.ts', target],
      ].map(([name, destination]) => [consumers + '/' + name, destination, rule, 'warn']),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 25_000);
