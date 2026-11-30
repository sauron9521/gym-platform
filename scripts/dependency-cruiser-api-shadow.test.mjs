import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'vitest';
import { inspectApiResolverShadow } from './dependency-cruiser-api-shadow.mjs';

test('API resolver shadow distinguishes aliases, relative imports and exact test edges without suppressing other violations', () => {
  const root = mkdtempSync(join(tmpdir(), 'gym-api-shadow-'));
  try {
    const files = {
      'apps/api/tsconfig.json': JSON.stringify({
        compilerOptions: {
          module: 'nodenext',
          moduleResolution: 'nodenext',
          paths: { '#src/*': ['./src/*'] },
        },
      }),
      'apps/api/src/core/users/public-api.ts':
        'export type Identity = string; export const value = 1;',
      'apps/api/src/core/workouts/allowed.ts':
        "import type { Identity } from '#src/core/users/public-api'; export type T = Identity;",
      'apps/api/src/core/workouts/relative.ts':
        "import { value } from '../users/public-api.js'; export const x = value;",
      'apps/api/src/core/workouts/missing.ts':
        "import type { Missing } from '../users/missing.js'; export type T = Missing;",
      'apps/api/src/core/users/private.ts': 'export const secret = 1;',
      'apps/api/src/api/admin/trainer-onboarding/controllers/trainer-review.controller.ts':
        'export const controller = 1;',
      'apps/api/src/api/admin/other.ts':
        "export const other = 1; import '#src/core/users/private'; import '#src/api/shared/shared'; import '#src/infra/database/db';",
      'apps/api/src/api/shared/shared.ts': 'export const shared = 1;',
      'apps/api/src/infra/database/db.ts': 'export const db = 1;',
      'apps/api/src/common/rate-limit/endpoint-policies.spec.ts':
        "import '#src/api/admin/trainer-onboarding/controllers/trainer-review.controller'; import '#src/api/admin/other';",
      'apps/api/src/common/other.spec.ts':
        "import '#src/api/admin/trainer-onboarding/controllers/trainer-review.controller';",
      'apps/api/src/core/users/runtime.ts':
        "import '#src/api/admin/trainer-onboarding/controllers/trainer-review.controller';",
    };
    for (const [path, source] of Object.entries(files)) {
      const target = join(root, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, source);
    }
    const report = inspectApiResolverShadow(root);
    assert.equal(report.candidate.unresolvedCoreAliases, 0);
    assert.ok(report.aliasMisclassifications.some((v) => v.from.endsWith('/allowed.ts')));
    assert.equal(report.existingTestEdges.length, 1);
    assert.ok(report.relative.some((v) => v.from.endsWith('/relative.ts')));
    assert.ok(report.relative.some((v) => v.from.endsWith('/missing.ts')));
    assert.ok(report.retained.some((v) => v.from.endsWith('/relative.ts')));
    assert.ok(report.retained.some((v) => v.from.endsWith('/endpoint-policies.spec.ts')));
    assert.ok(report.retained.some((v) => v.from.endsWith('/other.spec.ts')));
    assert.ok(report.retained.some((v) => v.from.endsWith('/runtime.ts')));
    for (const name of [
      'no-cross-audience-api-imports',
      'no-api-interface-private-feature-imports',
      'no-api-interface-database-imports',
    ]) {
      assert.ok(
        report.retained.some((v) => v.rule.name === name),
        name,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
