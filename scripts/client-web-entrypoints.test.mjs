import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

const bin = fileURLToPath(
  new URL('../node_modules/dependency-cruiser/bin/dependency-cruiser.mjs', import.meta.url),
);
const profiles = {
  trainer: {
    'features/auth': ['index', 'sign-out'],
    'features/notifications': ['index', 'bell', 'session'],
    'features/training-programs': ['index'],
    'widgets/trainer-shell': ['index'],
  },
  admin: {
    'features/notifications': ['index', 'bell', 'session'],
    'features/users': ['index'],
  },
  website: {
    'widgets/analytics': ['index'],
    'widgets/applications': ['index'],
    'widgets/content': ['index'],
    'widgets/home': ['index'],
    'widgets/layout': ['index', 'footer'],
  },
};

for (const [app, surfaces] of Object.entries(profiles)) {
  test(
    app + ' shadow rules resolve public and private slice imports',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'ovranto-web-slices-'));
      const source = 'apps/' + app + '/src';
      const caller = source + '/app/example';
      const config = fileURLToPath(
        new URL('../apps/' + app + '/.dependency-cruiser.slices-shadow.mjs', import.meta.url),
      );
      const files = {
        ['apps/' + app + '/tsconfig.json']: JSON.stringify({
          compilerOptions: {
            paths:
              app === 'website'
                ? { '@/*': ['./src/*'], '@widgets/*': ['./src/widgets/*'] }
                : { '@/*': ['./src/*'] },
          },
        }),
      };
      const allowed = [];
      const warnings = [];
      for (const [slice, entrypoints] of Object.entries(surfaces)) {
        const target = source + '/' + slice;
        const name = slice.replaceAll('/', '-');
        const rule = app + '-' + name + '-public-entrypoint';
        const alias = app === 'website' ? '@widgets/' + slice.split('/')[1] : '@/' + slice;
        const implementation = target + '/lib/private.ts';
        files[implementation] = 'export const value = 1; export type Value = number;';
        files[target + '/internal.ts'] = "export { value } from './lib/private';";
        allowed.push([target + '/internal.ts', implementation]);
        for (const entry of entrypoints) {
          const entryFile = target + '/' + entry + '.ts';
          const consumer = caller + '/' + name + '-' + entry + '.ts';
          files[entryFile] = "export { value } from './lib/private';";
          files[consumer] =
            "export { value } from '" + alias + (entry === 'index' ? '' : '/' + entry) + "';";
          allowed.push([consumer, entryFile]);
        }
        for (const [kind, specifier, destination] of [
          ['alias', alias + '/lib/private', implementation],
          ['relative', '../../' + slice + '/lib/private', implementation],
          ['type', '@/' + slice + '/lib/private', implementation],
          ['root', alias + '/internal', target + '/internal.ts'],
        ]) {
          const consumer = caller + '/' + name + '-private-' + kind + '.ts';
          files[consumer] =
            (kind === 'type' ? 'export type { Value }' : 'export { value }') +
            " from '" +
            specifier +
            "';";
          warnings.push([consumer, destination, rule, 'warn']);
        }
      }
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
