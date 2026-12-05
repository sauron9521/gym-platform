import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'vitest';

import {
  applicationPackageNames,
  findNamedApplicationImports,
  inspectNamedApplicationImports,
} from './dependency-cruiser-named-imports.mjs';

function withFixture(sources, run) {
  const root = mkdtempSync(join(tmpdir(), 'gym-named-app-import-'));
  try {
    for (const [path, name] of [
      ['apps/alpha', '@ovranto/alpha'],
      ['apps/beta', '@ovranto/beta'],
      ['packages/shared', '@ovranto/shared'],
      ['tooling/checks', '@ovranto/checks'],
    ]) {
      mkdirSync(join(root, path, 'src'), { recursive: true });
      writeFileSync(join(root, path, 'package.json'), JSON.stringify({ name }));
      writeFileSync(join(root, path, 'src', 'index.js'), 'export const value = 1;\n');
    }
    for (const [file, content] of Object.entries(sources)) {
      const full = join(root, file);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
    }
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('manifest discovery only considers application workspace package names', () => {
  withFixture({}, (root) => {
    assert.deepEqual([...applicationPackageNames(root)].sort(), [
      '@ovranto/alpha',
      '@ovranto/beta',
    ]);
  });
});

test('JSON graph rejects exact named application imports including type-only imports', () => {
  const graph = {
    modules: [
      {
        source: 'apps/alpha/src/index.ts',
        dependencies: [
          { module: '@ovranto/beta', dependencyTypes: ['type-only', 'import'] },
          { module: '@ovranto/shared', dependencyTypes: ['npm', 'import'] },
          { module: '@ovranto/beta/private', dependencyTypes: ['unknown'] },
        ],
      },
      {
        source: 'packages/shared/src/index.ts',
        dependencies: [{ module: '@ovranto/alpha' }],
      },
      {
        source: 'scripts/not-source.mjs',
        dependencies: [{ module: '@ovranto/beta' }],
      },
    ],
  };
  assert.deepEqual(
    findNamedApplicationImports(graph, new Set(['@ovranto/alpha', '@ovranto/beta'])),
    [
      'apps/alpha/src/index.ts: import of application @ovranto/beta',
      'packages/shared/src/index.ts: import of application @ovranto/alpha',
    ],
  );
});

test('malformed graph fails closed instead of silently accepting imports', () => {
  assert.throws(() => findNamedApplicationImports({}, new Set()), /Invalid/);
  assert.throws(
    () => findNamedApplicationImports({ modules: [{ source: 'apps/a/src/index.ts' }] }, new Set()),
    /Invalid dependency list/,
  );
});

test('real dependency-cruiser graph retains unresolved named app imports', () => {
  withFixture(
    {
      'apps/alpha/src/index.js': "import '@ovranto/beta';\n",
      'packages/shared/src/index.js': "export * from '@ovranto/alpha';\n",
    },
    (root) => {
      const result = inspectNamedApplicationImports(root);
      assert.deepEqual(result.violations, [
        'apps/alpha/src/index.js: import of application @ovranto/beta',
        'packages/shared/src/index.js: import of application @ovranto/alpha',
      ]);
    },
  );
});

test('dependency-cruiser ignores import-like text and allows named shared packages', () => {
  withFixture(
    {
      'apps/alpha/src/index.js':
        'const example = "import \'@ovranto/beta\'";\nimport "@ovranto/shared";\n',
    },
    (root) => {
      const result = inspectNamedApplicationImports(root);
      assert.deepEqual(result.violations, []);
    },
  );
});

test('required CI tooling gate enforces named and relative imports from parsed graph', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const tooling = ci.split('  tooling-contracts:\n')[1]?.split('\n  mobile-ios-dev-linux:')[0];
  assert.ok(tooling, 'Required tooling contracts job missing');
  assert.match(tooling, /run: pnpm architecture:cruise:boundaries/);
  assert.match(ci, /tooling-contracts/);
});

test('type-only TypeScript imports are present in the parsed graph', () => {
  withFixture(
    { 'apps/alpha/src/types.ts': "import type { Example } from '@ovranto/beta';\n" },
    (root) => {
      const result = inspectNamedApplicationImports(root);
      assert.ok(
        result.violations.some((message) =>
          message.includes('apps/alpha/src/types.ts: import of application @ovranto/beta'),
        ),
      );
    },
  );
});

test.each([
  ['spec file', 'apps/alpha/src/feature.spec.ts'],
  ['test file', 'apps/alpha/src/feature.test.ts'],
  ['test directory', 'apps/alpha/src/test/feature.ts'],
  ['tests directory', 'apps/alpha/src/tests/feature.ts'],
  ['e2e directory', 'apps/alpha/src/e2e/feature.ts'],
])('named application import in %s is checked', (_name, path) => {
  withFixture({ [path]: "import type { Example } from '@ovranto/beta';\n" }, (root) => {
    const result = inspectNamedApplicationImports(root);
    assert.ok(
      result.violations.includes(path + ': import of application @ovranto/beta'),
      result.violations.join('\n'),
    );
  });
});
