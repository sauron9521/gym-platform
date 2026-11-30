import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

import {
  buildReadinessReport,
  CUTOVER_GATES,
  inspectCutoverArtifacts,
  renderMarkdown,
  REQUIRED_ARTIFACTS,
  STAGING_BLOCKERS,
  verifySourceInventory,
  validateTestRelocations,
  validateSourceRelocations,
} from './api-migration-readiness.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const inventory = JSON.parse(
  readFileSync(join(root, 'apps/api/migration-source-inventory.json'), 'utf8'),
);

test('all historical E2E suites are mapped to module folders with no flat legacy TS suites', () => {
  const testRoot = join(root, 'apps/api/test');
  const relocationMap = JSON.parse(readFileSync(join(testRoot, 'relocations.json'), 'utf8'));
  const historicalE2e = inventory.files.filter((item) => item.path.endsWith('.e2e-spec.ts'));

  assert.equal(Object.keys(relocationMap).length, historicalE2e.length);
  for (const { path } of historicalE2e) {
    const relocated = relocationMap[path];
    assert.ok(relocated, 'Missing historical E2E relocation: ' + path);
    assert.match(relocated, /^test\/(?:e2e|integration)\/[a-z-]+\/[^/]+\.e2e-spec\.ts$/);
  }

  for (const directory of [testRoot, join(testRoot, 'integration')]) {
    const flatSuites = readdirSync(directory).filter((entry) => entry.endsWith('.e2e-spec.ts'));
    assert.deepEqual(flatSuites, []);
  }
});

test('all 302 historical source entries and 48 test paths are reconciled inside apps/api', () => {
  const counts = verifySourceInventory(inventory, root);
  assert.deepEqual(counts, {
    sourceFiles: 302,
    sourceRetired: 5,
    testFiles: 48,
    sourceUnchanged: 86,
    sourceAdapted: 216,
    testUnchanged: 2,
    testAdapted: 46,
  });
  assert.equal(inventory.legacy_commit, '79e53bc1b7a78bb3856ff2aeab2529559240521e');
});

test('source inventory rejects duplicates, path traversal and missing imported paths', () => {
  const first = inventory.files[0];
  for (const bad of [
    { ...first, path: 'src/../../secrets.txt' },
    { ...first, path: 'docs/README.md' },
    { ...first, path: 'src/not-imported-file.ts' },
    { ...first, legacy_sha: 'wrong-sha' },
    { ...first, at_audit: 'unverified' },
  ]) {
    const altered = { ...inventory, files: [bad, ...inventory.files.slice(1)] };
    assert.throws(() => verifySourceInventory(altered, root));
  }
  assert.throws(() =>
    verifySourceInventory(
      {
        ...inventory,
        files: [inventory.files[0], inventory.files[0], ...inventory.files.slice(2)],
      },
      root,
    ),
  );
});

test('legacy path relocation map validates test-only destinations without changing provenance', () => {
  const originalPaths = new Set(inventory.files.map((item) => item.path));
  const valid = {
    'test/body-measurements.e2e-spec.ts':
      'test/e2e/body-measurements/body-measurements.e2e-spec.ts',
  };
  assert.deepEqual(validateTestRelocations(valid, originalPaths), valid);

  for (const invalid of [
    { 'src/app.module.ts': 'test/e2e/app.e2e-spec.ts' },
    { 'test/missing.e2e-spec.ts': 'test/e2e/auth/missing.e2e-spec.ts' },
    { 'test/body-measurements.e2e-spec.ts': 'test/../secrets.txt' },
    { 'test/body-measurements.e2e-spec.ts': 'src/app.module.ts' },
    { 'test/body-measurements.e2e-spec.ts': 'test/body-measurements.e2e-spec.ts' },
    { 'test/body-measurements.e2e-spec.ts': 'test/app.e2e-spec.ts' },
    {
      'test/body-measurements.e2e-spec.ts': 'test/e2e/duplicate.e2e-spec.ts',
      'test/users.e2e-spec.ts': 'test/e2e/duplicate.e2e-spec.ts',
    },
  ]) {
    assert.throws(() => validateTestRelocations(invalid, originalPaths));
  }
  assert.throws(() => validateTestRelocations([], originalPaths));
});

test('source relocation map permits exact core moves and matching audience controller paths', () => {
  const originalPaths = new Set(inventory.files.map((item) => item.path));
  const controller = 'src/modules/users/controllers/users.controller.ts';
  const spec = 'src/modules/users/test/controllers/users.controller.spec.ts';
  const coreSource = 'src/modules/users/users.module.ts';
  const valid = {
    [coreSource]: 'src/core/accounts/accounts.module.ts',
    'src/modules/trainer-athletes/trainer-athletes.module.ts':
      'src/core/trainer-athlete-relationships/trainer-athlete-relationships.module.ts',
    'src/modules/trainer-athletes/controllers/trainer-athletes.controller.ts':
      'src/interfaces/shared/trainer-athlete-relationships/controllers/trainer-athletes.controller.ts',
    'src/modules/auth/auth.module.ts': 'src/core/authentication/authentication.module.ts',
    [controller]: 'src/interfaces/shared/accounts/controllers/users.controller.ts',
    [spec]: 'src/interfaces/shared/accounts/test/controllers/users.controller.spec.ts',
    'src/modules/auth/controllers/index.ts':
      'src/interfaces/shared/authentication/controllers/index.ts',
  };
  assert.deepEqual(validateSourceRelocations(valid, originalPaths), valid);
  for (const invalid of [
    { [coreSource]: 'src/core/authentication/users.module.ts' },
    {
      'src/modules/trainer-athletes/trainer-athletes.module.ts':
        'src/core/trainer-athlete-relationships/trainer-athletes.module.ts',
    },
    { 'src/modules/auth/auth.module.ts': 'src/core/authentication/auth.module.ts' },
    { 'src/modules/auth/auth.module.ts': 'src/core/accounts/authentication.module.ts' },
    { [coreSource]: 'src/core/accounts/users.module.ts' },
    { [coreSource]: 'src/core/accounts/other.module.ts' },
    { [coreSource]: 'src/core/accounts/../users.module.ts' },
    { 'src/modules/users/missing.ts': 'src/core/accounts/missing.ts' },
    { [controller]: 'src/interfaces/shared/authentication/controllers/users.controller.ts' },
    { [controller]: 'src/interfaces/shared/accounts/controllers/other.controller.ts' },
    { [controller]: 'src/interfaces/shared/accounts/test/controllers/users.controller.ts' },
    { [controller]: 'src/interfaces/shared/accounts/controllers/../users.controller.ts' },
    { [controller]: controller },
    { [controller]: 'test/e2e/users/users.e2e-spec.ts' },
    {
      'src/modules/users/controllers/missing.controller.ts':
        'src/interfaces/shared/accounts/controllers/missing.controller.ts',
    },
    { [controller]: 'src/interfaces/unknown/users/controllers/users.controller.ts' },
    {
      'src/modules/auth/controllers/index.ts':
        'src/interfaces/shared/accounts/controllers/index.ts',
    },
    {
      'src/modules/auth/controllers/index.ts':
        'src/interfaces/shared/authentication/controllers/other.ts',
    },
  ]) {
    assert.throws(() => validateSourceRelocations(invalid, originalPaths));
  }
  assert.throws(() => validateSourceRelocations([], originalPaths));
});

// A disposable filesystem fixture preserves the actual frozen inventory and maps.
// No files in the working checkout are modified by these negative tests.
function retirementFixture(run) {
  const scratch = mkdtempSync(join(tmpdir(), 'ovranto-nm062-'));
  const api = join(scratch, 'apps/api');
  const sourceMap = JSON.parse(
    readFileSync(join(root, 'apps/api/migration-source-relocations.json'), 'utf8'),
  );
  const testMap = JSON.parse(readFileSync(join(root, 'apps/api/test/relocations.json'), 'utf8'));
  const retired = ['controllers', 'mailers', 'providers', 'services', 'stores'].map(
    (folder) => 'src/modules/auth/' + folder + '/index.ts',
  );
  const write = (path, content = '') => {
    const file = join(api, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  };
  try {
    write('migration-source-relocations.json', JSON.stringify(sourceMap));
    write('test/relocations.json', JSON.stringify(testMap));
    for (const { path } of inventory.files) {
      if (!retired.includes(path)) write(sourceMap[path] ?? testMap[path] ?? path);
    }
    write('src/core/authentication/stores/prisma-mfa.store.ts');
    run({
      api,
      retired,
      sourceMap,
      write,
      verify: () => verifySourceInventory(inventory, scratch),
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

test('exact retirement retains historical accounting but rejects restored barrel paths', () => {
  retirementFixture(({ api, retired, sourceMap, write, verify }) => {
    assert.equal(verify().sourceRetired, 5);
    for (const legacy of retired) {
      for (const path of [legacy, sourceMap[legacy]]) {
        write(path);
        assert.throws(verify, /Retired barrel unexpectedly present/);
        rmSync(join(api, path));
      }
    }
    // A directory is also a reintroduced path, not an absent retired file.
    mkdirSync(join(api, sourceMap[retired[0]]));
    assert.throws(verify, /Retired barrel unexpectedly present/);
  });
});

test('a retired barrel cannot excuse a missing replacement or another inventory file', () => {
  retirementFixture(({ api, write, verify }) => {
    const replacement = 'src/core/authentication/stores/prisma-mfa.store.ts';
    rmSync(join(api, replacement));
    assert.throws(verify, /Retired barrel replacement missing/);
    write(replacement);
    rmSync(join(api, 'src/app.module.ts'));
    assert.throws(verify, /Source or test file missing/);
  });
});

test('retirement requires the original exact relocation', () => {
  retirementFixture(({ retired, sourceMap, write, verify }) => {
    delete sourceMap[retired[0]];
    write('migration-source-relocations.json', JSON.stringify(sourceMap));
    assert.throws(verify, /Retired barrel provenance mismatch/);
  });
});

test('required infrastructure is checked and staging omissions are explicit', () => {
  const artifacts = inspectCutoverArtifacts(root);
  assert.deepEqual(artifacts.missingRequired, []);
  assert.equal(REQUIRED_ARTIFACTS.length >= 12, true);
  for (const path of STAGING_BLOCKERS) {
    assert.ok(path.startsWith('.github/workflows/'));
    assert.ok(artifacts.staging.some((entry) => entry.path === path));
  }
});

test('readiness report is unconditionally NO-GO without validated operator evidence', () => {
  const report = buildReadinessReport(inventory, root);
  const text = renderMarkdown(report);
  assert.equal(report.status, 'NO_GO');
  assert.equal(report.releaseApprovalGranted, false);
  assert.equal(report.requiredOperatorEvidence.length, 8);
  assert.equal(CUTOVER_GATES.length, 8);
  assert.match(text, /production NO-GO/);
  assert.match(text, /staging/);
  assert.match(text, /Prisma schemas: 10/);
  assert.match(text, /Current source files: 297/);
  assert.match(text, /Reviewed retired re-export-only source paths: 5/);
  assert.match(text, /Human-reviewed evidence/);
});

test('report cannot conceal missing required files or invent approval', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'gym-cutover-preflight-'));
  try {
    const result = inspectCutoverArtifacts(scratch);
    assert.equal(result.missingRequired.length, REQUIRED_ARTIFACTS.length);
    assert.equal(result.missingStaging.length, STAGING_BLOCKERS.length);
    assert.ok(!existsSync(join(scratch, '.github/workflows/ci.yml')));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
