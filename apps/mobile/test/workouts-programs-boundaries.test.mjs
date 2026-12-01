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
const surfaces = {
  workouts: [
    'index',
    'create',
    'create-schema',
    'details',
    'edit',
    'title-policy',
    'presentation',
    'calendar',
    'draft-lifecycle',
    'draft-contract',
    'draft-submission',
    'timer',
    'timer-view',
    'keep-awake',
    'previous-sets',
    'previous-set-query',
    'set-row',
    'active-card',
  ],
  programs: ['index', 'pagination'],
};

for (const platform of ['native', 'web']) {
  test(
    platform + ' resolves public entrypoints and preserves lazy platform draft storage',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'ovranto-mobile-workout-boundaries-'));
      const app = 'apps/mobile';
      const source = app + '/src';
      const caller = source + '/screens/example';
      const config = fileURLToPath(
        new URL(
          '../.dependency-cruiser.workouts-programs' +
            (platform === 'web' ? '-web' : '') +
            '-shadow.mjs',
          import.meta.url,
        ),
      );
      const files = {
        [app + '/tsconfig.json']: JSON.stringify({
          compilerOptions: { paths: { '@/*': ['./src/*'] } },
        }),
      };
      const allowed = [];
      const warnings = [];
      for (const [slice, entrypoints] of Object.entries(surfaces)) {
        const target = source + '/features/' + slice;
        const alias = '@/features/' + slice;
        const implementation = target + '/model/private.ts';
        const rule = 'mobile-features-' + slice + '-public-entrypoint';
        files[implementation] = 'export const value = 1; export type Value = number;';
        files[target + '/internal.ts'] = "export { value } from './model/private';";
        allowed.push([target + '/internal.ts', implementation]);
        for (const entry of entrypoints) {
          const entryFile = target + '/' + entry + '.ts';
          const consumer = caller + '/' + slice + '-' + entry + '.ts';
          files[entryFile] = "export { value } from './model/private';";
          files[consumer] =
            "export { value } from '" + alias + (entry === 'index' ? '' : '/' + entry) + "';";
          allowed.push([consumer, entryFile]);
        }
        for (const [kind, specifier, destination] of [
          ['alias', alias + '/model/private', implementation],
          ['relative', '../../features/' + slice + '/model/private', implementation],
          ['type', alias + '/model/private', implementation],
          ['root', alias + '/internal', target + '/internal.ts'],
        ]) {
          const consumer = caller + '/' + slice + '-private-' + kind + '.ts';
          files[consumer] =
            (kind === 'type' ? 'export type { Value }' : 'export { value }') +
            " from '" +
            specifier +
            "';";
          warnings.push([consumer, destination, rule, 'warn']);
        }
      }
      const model = source + '/features/workouts/model/';
      files[model + 'lifecycle.ts'] =
        "export const storage = () => import('./encrypted-draft-storage');";
      files[model + 'encrypted-draft-storage-contract.ts'] =
        'export type Storage = { platform: string };';
      files[model + 'encrypted-draft-storage.ts'] =
        "import type { Storage } from './encrypted-draft-storage-contract'; export const storage: Storage = { platform: 'native' };";
      files[model + 'encrypted-draft-storage.web.ts'] =
        "import type { Storage } from './encrypted-draft-storage-contract'; export const storage: Storage = { platform: 'web' };";
      const adapter =
        model + 'encrypted-draft-storage' + (platform === 'web' ? '.web' : '') + '.ts';
      allowed.push(
        [model + 'lifecycle.ts', adapter],
        [adapter, model + 'encrypted-draft-storage-contract.ts'],
      );
      try {
        for (const [file, content] of Object.entries(files)) {
          const destination = join(root, file);
          mkdirSync(dirname(destination), { recursive: true });
          writeFileSync(destination, content);
        }
        const result = spawnSync(
          process.execPath,
          [bin, '--config', config, '--output-type', 'json', source],
          { cwd: root, encoding: 'utf8', timeout: 20_000 },
        );
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stderr || result.stdout);
        const { modules, summary } = JSON.parse(result.stdout);
        const dependencies = new Map(
          modules.map(({ source, dependencies }) => [source, dependencies]),
        );
        for (const [from, to] of allowed) {
          assert.ok(
            dependencies.get(from)?.some((edge) => edge.resolved === to),
            from,
          );
        }
        assert.ok(
          dependencies
            .get(model + 'lifecycle.ts')
            ?.some((edge) => edge.resolved === adapter && edge.dynamic),
        );
        assert.ok(
          dependencies
            .get(adapter)
            ?.some(
              (edge) =>
                edge.resolved === model + 'encrypted-draft-storage-contract.ts' &&
                edge.dependencyTypes.includes('type-only'),
            ),
        );
        assert.equal(
          modules.flatMap((module) => module.dependencies).filter((edge) => edge.circular).length,
          0,
        );
        for (const [from, to] of warnings) {
          assert.ok(
            dependencies
              .get(from)
              ?.some(
                (edge) =>
                  edge.resolved === to &&
                  (!from.endsWith('-type.ts') || edge.dependencyTypes.includes('type-only')),
              ),
            from,
          );
        }
        assert.deepEqual(
          summary.violations
            .map(({ from, to, rule: { name, severity } }) => [from, to, name, severity])
            .sort(),
          warnings.sort(),
        );
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
    25_000,
  );
}
