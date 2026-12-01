import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { test } from 'vitest';
import { clientBoundaryConfig } from '../tooling/config/client-boundaries.mjs';
import { cruiseClient, inspectClientGraph, validatePeerContracts } from './client-boundaries.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const peerRegistry = JSON.parse(read('tooling/config/client-peer-contracts.json'));

for (const [app, canonical, slice, layers] of [
  [
    'athlete',
    '@features/workouts',
    'features/workouts',
    ['app', 'features', 'i18n', 'shared', 'widgets'],
  ],
  ['website', '@widgets/home', 'widgets/home', ['app', 'i18n', 'shared', 'widgets']],
]) {
  test(app + ' production and component resolvers no longer configure the catch-all alias', () => {
    const prefix = 'apps/' + app + '/';
    const config = JSON.parse(read(prefix + 'tsconfig.json'));
    const paths = Object.fromEntries(
      layers.map((layer) => ['@' + layer + '/*', ['./src/' + layer + '/*']]),
    );
    assert.deepEqual(config.compilerOptions.paths, paths);
    const parsed = ts.getParsedCommandLineOfConfigFile(
      join(root, prefix, 'tsconfig.json'),
      {},
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: (diagnostic) =>
          assert.fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')),
      },
    );
    assert.ok(parsed);
    assert.deepEqual(parsed.options.paths, paths);
    const consumer = join(root, prefix, 'src/app/page.tsx');
    assert.equal(
      ts.resolveModuleName('@/' + slice, consumer, parsed.options, ts.sys).resolvedModule,
      undefined,
    );
    assert.equal(
      ts.resolveModuleName(canonical, consumer, parsed.options, ts.sys).resolvedModule
        ?.resolvedFileName,
      join(root, prefix, 'src', slice, 'index.ts').replaceAll('\\', '/'),
    );
    const componentConfig = read(prefix + 'vitest.components.config.mts');
    assert.match(componentConfig, /tsconfigPaths: true/);
    assert.match(componentConfig, /alias: reactDomTestAliases\(rendererPath\)/);
    assert.doesNotMatch(componentConfig, /['"]@['"]\s*:/);
    assert.match(read(prefix + 'vitest.config.mts'), /tsconfigPaths: true/);
    for (const alias of Object.values(JSON.parse(read(prefix + 'components.json')).aliases)) {
      assert.ok(alias.startsWith('@shared/'), alias);
    }
  });

  for (const runtime of ['server', 'browser']) {
    test(
      app + ' ' + runtime + ' rejects retired alias even if an old mapping is reintroduced',
      () => {
        const fixture = mkdtempSync(join(tmpdir(), 'ovranto-retired-alias-'));
        const prefix = 'apps/' + app + '/';
        const files = {
          [prefix + 'tsconfig.json']: JSON.stringify({
            compilerOptions: {
              paths: {
                '@/*': ['./src/*'],
                ['@' + slice.split('/')[0] + '/*']: ['./src/' + slice.split('/')[0] + '/*'],
              },
            },
          }),
          [prefix + 'src/' + slice + '/index.ts']:
            'export const value = 1; export type Value = number;',
          [prefix + 'src/app/allowed.ts']: "export { value } from '" + canonical + "';",
          [prefix + 'src/app/legacy.ts']: "export { value } from '@/" + slice + "';",
          [prefix + 'src/app/type.ts']: "export type { Value } from '@/" + slice + "';",
          [prefix + 'src/app/dynamic.ts']: "export const load = () => import('@/" + slice + "');",
        };
        try {
          for (const [name, content] of Object.entries(files)) {
            const file = join(fixture, name);
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, content);
          }
          const config = clientBoundaryConfig(app, runtime);
          const graph = cruiseClient(fixture, config, app);
          assert.equal(graph.summary.error, 0);
          const report = inspectClientGraph(
            graph,
            config,
            app,
            validatePeerContracts(peerRegistry),
          );
          assert.deepEqual(
            report.violations,
            ['dynamic', 'legacy', 'type'].map(
              (name) => 'retired-root-alias: ' + prefix + 'src/app/' + name + '.ts -> @/' + slice,
            ),
          );
        } finally {
          rmSync(fixture, { recursive: true, force: true });
        }
      },
      30000,
    );
  }
}

test('other clients retain their existing sole app-root aliases', () => {
  for (const app of ['trainer', 'admin', 'mobile']) {
    assert.deepEqual(JSON.parse(read('apps/' + app + '/tsconfig.json')).compilerOptions.paths, {
      '@/*': ['./src/*'],
    });
  }
});
