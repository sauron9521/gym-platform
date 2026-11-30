import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'vitest';
import {
  buildCoverageInventory,
  isProductionSourcePath,
  listProductionSourcePaths,
  renderCoverageInventory,
} from './coverage-inventory.mjs';

const covered = { lines: { covered: 2, total: 4 } };
const summary = (paths) =>
  Object.fromEntries([['total', covered], ...paths.map((path) => [path, covered])]);

describe('coverage source inventory', () => {
  it('normalizes POSIX, Windows and relative source paths without double counting', () => {
    const inventory = buildCoverageInventory(
      [
        'src/core/auth/services/auth.service.ts',
        'src/core/auth/services/auth.service.ts',
        'src/core/training-programs/services/program.service.ts',
        'src/main.ts',
      ],
      summary([
        '/home/runner/work/app/src/core/auth/services/auth.service.ts',
        'C:\\dev\\app\\src\\main.ts',
      ]),
    );

    assert.equal(inventory.eligible, 3);
    assert.equal(inventory.measured, 2);
    assert.deepEqual(inventory.unmeasuredPaths, [
      'src/core/training-programs/services/program.service.ts',
    ]);
    assert.deepEqual(
      inventory.scopes,
      [
        { scope: 'core/auth', eligible: 1, measured: 1, unmeasured: 0 },
        { scope: 'core/training-programs', eligible: 1, measured: 0, unmeasured: 1 },
        { scope: 'main.ts', eligible: 1, measured: 1, unmeasured: 0 },
      ].sort((a, b) => a.scope.localeCompare(b.scope)),
    );
  });

  it('excludes specs, declarations, generated files, barrels and type-only folders', () => {
    for (const path of [
      'src/core/auth/test/auth.spec.ts',
      'src/common/config/env.spec.ts',
      'src/core/auth/auth.test.ts',
      'src/core/auth/auth.e2e-spec.ts',
      'src/infra/database/generated/prisma/client.ts',
      'src/core/auth/index.ts',
      'src/common/declarations.d.ts',
      'src/core/auth/types/auth-store.types.ts',
      'src/core/auth/example.types.ts',
      'test/fixtures/example.ts',
      'docs/example.ts',
    ]) {
      assert.equal(isProductionSourcePath(path), false, path);
    }
    assert.equal(isProductionSourcePath('src/core/auth/services/auth.service.ts'), true);
    assert.equal(isProductionSourcePath('src/infra/openapi/openapi.ts'), true);
    assert.equal(isProductionSourcePath('src/core/auth/components/widget.tsx'), true);
  });

  it('recursively enumerates eligible source files and ignores test/helper directories', () => {
    const root = mkdtempSync(join(tmpdir(), 'gym-inventory-'));
    try {
      for (const path of [
        'src/core/workouts/services/workouts.service.ts',
        'src/main.ts',
        'src/core/workouts/test/workouts.spec.ts',
        'src/core/workouts/types/workout.types.ts',
        'src/infra/database/generated/prisma/client.ts',
        'src/common/index.ts',
      ]) {
        const target = join(root, path);
        mkdirSync(join(target, '..'), { recursive: true });
        writeFileSync(target, 'export {};');
      }
      assert.deepEqual(listProductionSourcePaths(root), [
        'src/core/workouts/services/workouts.service.ts',
        'src/main.ts',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('groups migrated audience adapters separately without counting their test files', () => {
    const paths = [
      'src/core/accounts/accounts.module.ts',
      'src/interfaces/admin/accounts/controllers/admin-users.controller.ts',
      'src/interfaces/admin/accounts/test/controllers/admin-users.controller.spec.ts',
      'src/interfaces/shared/accounts/controllers/users.controller.ts',
      'src/interfaces/admin/admin-api.module.ts',
      'src/interfaces/api.module.ts',
    ];
    const inventory = buildCoverageInventory(paths, summary([paths[1], paths[4]]));

    assert.equal(inventory.eligible, 5);
    assert.equal(inventory.measured, 2);
    assert.deepEqual(
      inventory.scopes.map(({ scope, eligible, measured }) => [scope, eligible, measured]),
      [
        ['api', 1, 0],
        ['api/admin', 1, 1],
        ['api/admin/accounts', 1, 1],
        ['api/shared/accounts', 1, 0],
        ['core/accounts', 1, 0],
      ],
    );
  });

  it('fails closed if the summary or source tree is empty', () => {
    assert.throws(
      () => buildCoverageInventory(['src/main.ts'], {}),
      /Missing aggregate coverage total/,
    );
    assert.throws(
      () => buildCoverageInventory(['src/main.ts'], { total: covered }),
      /no production source file entries/,
    );
    assert.throws(
      () => buildCoverageInventory([], summary(['src/main.ts'])),
      /No eligible production source files/,
    );
  });

  it('does not mistake a covered test file for a measured production file', () => {
    const inventory = buildCoverageInventory(
      ['src/core/auth/auth.service.ts', 'src/core/auth/test/auth.spec.ts'],
      summary(['src/core/auth/auth.service.ts', 'src/core/auth/test/auth.spec.ts']),
    );
    assert.equal(inventory.measured, 1);
    assert.equal(inventory.eligible, 1);
    assert.equal(inventory.unmeasured, 0);
  });

  it('renders a capped, deterministic Markdown inventory without inventing coverage percentages', () => {
    const inventory = buildCoverageInventory(
      [
        'src/core/auth/services/auth.service.ts',
        'src/core/auth/services/session.service.ts',
        'src/core/auth/services/token.service.ts',
        'src/core/workouts/workouts.service.ts',
      ],
      summary(['src/core/workouts/workouts.service.ts']),
    );
    const markdown = renderCoverageInventory(inventory, 2);

    assert.match(markdown, /1 of 4/);
    assert.match(markdown, /3\*\* do not/);
    assert.match(markdown, /\| core\/auth \| 3 \| 0 \| 3 \|/);
    assert.match(markdown, /additional paths are in/);
    assert.match(markdown, /auth\.service\.ts/);
    assert.match(markdown, /session\.service\.ts/);
    assert.doesNotMatch(markdown, /token\.service\.ts/);
    assert.match(markdown, /Inventory, not zero coverage/);
  });
});
