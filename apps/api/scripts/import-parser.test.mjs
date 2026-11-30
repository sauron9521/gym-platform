import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  parseClassConstructorDependencies,
  parseModuleImports,
  parseNestModuleExports,
  parseNestModuleMetadata,
} from './import-parser.mjs';

const scan = (source) => parseModuleImports(source, 'fixtures/example.ts');

test('distinguishes type-only and value imports including mixed bindings', () => {
  const imports = scan(
    [
      "import type { A, B } from './types-only.js';",
      "import { type A, type B as Renamed } from './inline-types.js';",
      "import { type A, value as B } from './mixed.js';",
      "import Core, { type A } from './default.js';",
      "import * as namespace from './namespace.js';",
      "import './side-effect.js';",
    ].join('\n'),
  );
  assert.deepEqual(
    imports.map(({ path, typeOnly }) => [path, typeOnly]),
    [
      ['./types-only.js', true],
      ['./inline-types.js', true],
      ['./mixed.js', false],
      ['./default.js', false],
      ['./namespace.js', false],
      ['./side-effect.js', false],
    ],
  );
});

test('detects runtime and type-only re-exports', () => {
  const imports = scan(
    [
      "export type { User } from './type-export.js';",
      "export { type User, type Member } from './inline-type-export.js';",
      "export { type User, runtime } from './mixed-export.js';",
      "export * from './star-export.js';",
      "export type * from './star-types.js';",
      "export * as lib from './namespace-export.js';",
      "export {} from './empty-export.js';",
    ].join('\n'),
  );
  assert.deepEqual(
    imports.map(({ path, typeOnly }) => [path, typeOnly]),
    [
      ['./type-export.js', true],
      ['./inline-type-export.js', true],
      ['./mixed-export.js', false],
      ['./star-export.js', false],
      ['./star-types.js', true],
      ['./namespace-export.js', false],
      ['./empty-export.js', false],
    ],
  );
});

test('detects literal dynamic imports and distinguishes type queries', () => {
  const imports = scan(
    [
      "const promise = import('./live.js');",
      'const template = import(' +
        String.fromCharCode(96) +
        './literal.js' +
        String.fromCharCode(96) +
        ');',
      "const requireValue = require('./legacy.js');",
      "type TypeQuery = import('./type-query.js').TypeQuery;",
      "type TypeOfQuery = typeof import('./typeof-query.js').something;",
    ].join('\n'),
  );
  assert.deepEqual(
    imports.map(({ path, typeOnly, kind }) => [path, typeOnly, kind]),
    [
      ['./live.js', false, 'dynamic-import'],
      ['./literal.js', false, 'dynamic-import'],
      ['./legacy.js', false, 'require'],
      ['./type-query.js', true, 'type-query'],
      ['./typeof-query.js', true, 'type-query'],
    ],
  );
});

test('ignores comments, plain strings, regexes and unrelated from clauses', () => {
  const fakePath = '#src/core/other/controllers/private.controller';
  const imports = scan(
    [
      '// import { X } from "' + fakePath + '";',
      '/* export * from "' + fakePath + '"; */',
      'const text = "import(' + fakePath + ')";',
      'const regexp = /import\\(/;',
      'const from = { value: "from ' + fakePath + '" };',
      'export const value = 1;',
    ].join('\n'),
  );
  assert.deepEqual(imports, []);
});

test('computed dynamic imports emit an actionable unresolved marker', () => {
  const statement =
    'const value = import(' +
    String.fromCharCode(96) +
    './core/$' +
    '{name}.js' +
    String.fromCharCode(96) +
    ');';
  const imports = scan(statement);
  assert.equal(imports.length, 1);
  assert.equal(imports[0].path, null);
  assert.equal(imports[0].kind, 'dynamic-unresolved');
  assert.equal(imports[0].line, 1);
});

test('handles multiple statements separated only by newlines', () => {
  const imports = scan(
    [
      "import { A } from './first.js'",
      "export { B } from './second.js'",
      "import type { C } from './third.js'",
    ].join('\n'),
  );
  assert.deepEqual(
    imports.map(({ path }) => path),
    ['./first.js', './second.js', './third.js'],
  );
});

test('tracks original named runtime service symbols rather than local import aliases', () => {
  const imports = scan(
    [
      "import { FirstService as Local, type TypeOnly } from './services/first.service';",
      "import type { OtherService } from './services/other.service';",
      "import { type OnlyType } from './services/third.service';",
    ].join('\n'),
  );
  assert.deepEqual(
    imports.map(({ symbols }) => symbols),
    [['FirstService'], [], []],
  );
});

test('extracts explicit Nest @Module exports from TypeScript AST only', () => {
  const exported = parseNestModuleExports(
    [
      "import { Module } from '@nestjs/common';",
      '@Module({ providers: [VisibleService, PrivateService], exports: [VisibleService] })',
      'export class FeatureModule {}',
    ].join('\n'),
  );
  assert.deepEqual([...exported], ['VisibleService']);
  assert.deepEqual([...parseNestModuleExports('export class EmptyModule {}')], []);
});

test('reads literal local providers and controllers without treating factory tokens as classes', () => {
  const metadata = parseNestModuleMetadata(
    [
      "import { Module } from '@nestjs/common';",
      '@Module({',
      '  providers: [VisibleService, { provide: MY_TOKEN, useValue: 42 }, HiddenRepository],',
      '  controllers: [VisibleController],',
      '  exports: [VisibleService],',
      '})',
      'export class FeatureModule {}',
    ].join('\n'),
  );
  assert.deepEqual([...metadata.providers], ['VisibleService', 'HiddenRepository']);
  assert.deepEqual([...metadata.controllers], ['VisibleController']);
  assert.deepEqual([...metadata.exports], ['VisibleService']);
});

test('reads class constructor types while ignoring tokens, optional and external primitives', () => {
  const classes = parseClassConstructorDependencies(
    [
      '@Injectable()',
      'export class OwnerService {',
      '  constructor(',
      '    private readonly helper: HelperService,',
      "    @Inject('CUSTOM_TOKEN') private readonly viaToken: TokenService,",
      '    @Optional() private readonly maybe: OptionalService,',
      '    private readonly external: Promise<string>,',
      '    private readonly count: number,',
      '  ) {}',
      '}',
      'export class HelperService {}',
    ].join('\n'),
  );
  assert.deepEqual(classes, [
    { name: 'OwnerService', dependencies: ['HelperService', 'Promise'] },
    { name: 'HelperService', dependencies: [] },
  ]);
});

test('optionally records the exact static import clause without changing default parser records', () => {
  const source =
    "import type { A, B as C } from 'lib'; import { x, type Y } from 'lib'; export type { X } from 'lib';";
  const normal = scan(source);
  assert.ok(normal.every((entry) => !Object.hasOwn(entry, 'clause')));
  const detailed = parseModuleImports(source, 'fixture.ts', { includeImportClause: true });
  assert.deepEqual(
    detailed.map(({ clause }) => clause),
    ['type { A, B as C }', '{ x, type Y }', undefined],
  );
  assert.deepEqual(
    detailed.map(({ clause: _clause, ...record }) => record),
    normal,
  );
});
