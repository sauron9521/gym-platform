#!/usr/bin/env node
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

export const CUTOVER_GATES = Object.freeze([
  {
    id: 'signed-ghcr-images',
    label: 'Publish and verify both digest-pinned, attested GHCR images',
  },
  {
    id: 'signed-staging-smoke',
    label: 'Run an ephemeral signed-image staging smoke against PostgreSQL and Redis',
  },
  {
    id: 'two-release-rollback',
    label: 'Prove old/new runtime compatibility, safe migrations and runtime rollback',
  },
  {
    id: 'api-functional-parity',
    label: 'Validate authentication, profiles, exercises, workouts, trainer workflows and mail',
  },
  {
    id: 'backup-offsite-restore',
    label: 'Verify encrypted off-site PostgreSQL and avatar backups, and a full restore drill',
  },
  {
    id: 'production-security',
    label: 'Review TLS, reverse proxy, cookies, CSRF, rate limits, secrets and storage access',
  },
  {
    id: 'alert-delivery',
    label: 'Demonstrate monitoring, alert delivery, acknowledgement and escalation',
  },
  {
    id: 'cutover-approval',
    label:
      'Obtain an explicit operator change window, rollback plan and repository handover approval',
  },
]);

export const REQUIRED_ARTIFACTS = Object.freeze([
  'apps/api/Dockerfile',
  'apps/api/migration-baseline.json',
  'apps/api/test/migration-baseline.test.mjs',
  'apps/api/openapi/openapi.json',
  'packages/api-client/src/generated/schema.d.ts',
  '.github/workflows/ci.yml',
  '.github/workflows/release-artifacts.yml',
  '.github/workflows/publish-ghcr.yml',
  'infra/docker/compose.prod.yaml',
  'scripts/backup-production.sh',
  'scripts/restore-drill.sh',
  'scripts/monitoring-collect.sh',
  'scripts/monitoring-forward.sh',
  'ops/monitoring/alerts.rules.yml',
  'ops/monitoring/slo.rules.yml',
]);

export const STAGING_BLOCKERS = Object.freeze([
  '.github/workflows/staging-ghcr.yml',
  '.github/workflows/staging-upgrade-rollback.yml',
  '.github/workflows/production-readiness.yml',
]);

function safeInventoryPath(value) {
  if (typeof value !== 'string' || !(value.startsWith('src/') || value.startsWith('test/'))) {
    return false;
  }
  return (
    /^[a-zA-Z0-9_./-]+$/.test(value) &&
    !value.split('/').includes('..') &&
    !value.split('/').includes('.') &&
    !value.endsWith('/')
  );
}

function regularFile(path) {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
}

// Legacy inventory paths remain immutable: only current physical test locations vary.
export function validateTestRelocations(relocations, originalPaths) {
  if (!relocations || typeof relocations !== 'object' || Array.isArray(relocations)) {
    throw new Error('Invalid test relocation map');
  }

  const destinations = new Set();
  for (const [legacyPath, currentPath] of Object.entries(relocations)) {
    if (
      !safeInventoryPath(legacyPath) ||
      !legacyPath.startsWith('test/') ||
      !originalPaths.has(legacyPath) ||
      !safeInventoryPath(currentPath) ||
      !currentPath.startsWith('test/') ||
      currentPath === legacyPath ||
      originalPaths.has(currentPath) ||
      destinations.has(currentPath)
    ) {
      throw new Error('Invalid or duplicate test relocation');
    }
    destinations.add(currentPath);
  }
  return relocations;
}

// Source relocations are separate from historical E2E relocations. Preserve
// feature ownership and filenames while allowing reviewed audience adapters
// and recorded core directory/module renames.
const relocatedCoreFeatures = new Map([
  ['auth', 'authentication'],
  ['users', 'accounts'],
  ['trainer-athletes', 'trainer-athlete-relationships'],
]);

export function validateSourceRelocations(relocations, originalPaths) {
  if (!relocations || typeof relocations !== 'object' || Array.isArray(relocations)) {
    throw new Error('Invalid source relocation map');
  }
  const destinations = new Set();
  for (const [legacyPath, currentPath] of Object.entries(relocations)) {
    const legacy = /^src\/modules\/([a-z-]+)\/(.+)$/.exec(legacyPath);
    const current =
      typeof currentPath === 'string'
        ? /^src\/interfaces\/(?:public|shared|athlete|trainer|admin)\/([a-z-]+)\/((?:test\/)?controllers\/[a-z0-9.-]+\.ts)$/.exec(
            currentPath,
          )
        : null;
    const [, legacyFeature, legacyFile] = legacy ?? [];
    const feature = relocatedCoreFeatures.get(legacyFeature) ?? legacyFeature;
    const coreFile =
      legacyFile === legacyFeature + '.module.ts' ? feature + '.module.ts' : legacyFile;
    const coreMove = legacy && currentPath === 'src/core/' + feature + '/' + coreFile;
    const audienceMove = legacy && current && feature === current[1] && legacyFile === current[2];
    if (
      !safeInventoryPath(legacyPath) ||
      !safeInventoryPath(currentPath) ||
      (!coreMove && !audienceMove) ||
      !originalPaths.has(legacyPath) ||
      originalPaths.has(currentPath) ||
      destinations.has(currentPath)
    ) {
      throw new Error('Invalid or duplicate source relocation');
    }
    destinations.add(currentPath);
  }
  return relocations;
}

// NM06.2: exact retirement of re-export-only files after #1113.
// Retain original provenance and require all concrete implementation files.
const retiredAuthenticationBarrels = new Map([
  [
    'src/modules/auth/controllers/index.ts',
    {
      relocated: 'src/interfaces/shared/authentication/controllers/index.ts',
      replacements: ['src/interfaces/shared/authentication/controllers/sessions.controller.ts'],
    },
  ],
  [
    'src/modules/auth/mailers/index.ts',
    {
      relocated: 'src/core/authentication/mailers/index.ts',
      replacements: [
        'src/core/authentication/mailers/email-verification.mailer.ts',
        'src/core/authentication/mailers/password-reset.mailer.ts',
      ],
    },
  ],
  [
    'src/modules/auth/providers/index.ts',
    {
      relocated: 'src/core/authentication/providers/index.ts',
      replacements: [
        'src/core/authentication/providers/session-auth.provider.ts',
        'src/core/authentication/providers/jwt-auth.provider.ts',
      ],
    },
  ],
  [
    'src/modules/auth/services/index.ts',
    {
      relocated: 'src/core/authentication/services/index.ts',
      replacements: [
        'src/core/authentication/services/credentials.service.ts',
        'src/core/authentication/services/token-cleanup.service.ts',
      ],
    },
  ],
  [
    'src/modules/auth/stores/index.ts',
    {
      relocated: 'src/core/authentication/stores/index.ts',
      replacements: [
        'src/core/authentication/stores/prisma-session.store.ts',
        'src/core/authentication/stores/prisma-token.store.ts',
        'src/core/authentication/stores/prisma-mfa.store.ts',
      ],
    },
  ],
]);

function pathIsAbsent(path) {
  try {
    lstatSync(path);
    return false;
  } catch (error) {
    if (error?.code === 'ENOENT') return true;
    throw error;
  }
}

export function verifySourceInventory(inventory, checkoutRoot) {
  if (
    !inventory ||
    inventory.legacy_repository !== 'sauron9521/gym-api-nestjs' ||
    inventory.monorepo_repository !== 'sauron9521/gym-platform' ||
    !/^[a-f0-9]{40}$/.test(inventory.legacy_commit ?? '') ||
    !/^[a-f0-9]{40}$/.test(inventory.monorepo_commit ?? '') ||
    !Array.isArray(inventory.files)
  ) {
    throw new Error('Invalid migration inventory provenance');
  }

  const originalPaths = new Set(inventory.files.map((item) => item.path));
  const testRelocationFile = join(checkoutRoot, 'apps/api/test/relocations.json');
  const sourceRelocationFile = join(checkoutRoot, 'apps/api/migration-source-relocations.json');
  const relocations = {
    ...validateTestRelocations(
      existsSync(testRelocationFile) ? JSON.parse(readFileSync(testRelocationFile, 'utf8')) : {},
      originalPaths,
    ),
    ...validateSourceRelocations(
      existsSync(sourceRelocationFile)
        ? JSON.parse(readFileSync(sourceRelocationFile, 'utf8'))
        : {},
      originalPaths,
    ),
  };

  const encountered = new Set();
  const counters = {
    sourceFiles: 0,
    sourceRetired: 0,
    testFiles: 0,
    sourceUnchanged: 0,
    sourceAdapted: 0,
    testUnchanged: 0,
    testAdapted: 0,
  };

  for (const item of inventory.files) {
    if (
      !safeInventoryPath(item?.path) ||
      !/^[a-f0-9]{40}$/.test(item.legacy_sha ?? '') ||
      !['unchanged', 'adapted'].includes(item.at_audit) ||
      encountered.has(item.path)
    ) {
      throw new Error('Invalid or duplicate source inventory entry');
    }
    encountered.add(item.path);
    const currentPath = relocations[item.path] ?? item.path;
    const retired = retiredAuthenticationBarrels.get(item.path);
    if (retired) {
      if (currentPath !== retired.relocated || item.at_audit !== 'unchanged') {
        throw new Error('Retired barrel provenance mismatch: ' + item.path);
      }
      for (const path of [item.path, currentPath]) {
        if (!pathIsAbsent(join(checkoutRoot, 'apps/api', path))) {
          throw new Error('Retired barrel unexpectedly present: ' + path);
        }
      }
      for (const replacement of retired.replacements) {
        if (!regularFile(join(checkoutRoot, 'apps/api', replacement))) {
          throw new Error('Retired barrel replacement missing: ' + replacement);
        }
      }
      counters.sourceRetired++;
    } else {
      if (!regularFile(join(checkoutRoot, 'apps/api', currentPath))) {
        throw new Error('Source or test file missing: ' + item.path + ' -> ' + currentPath);
      }
      if (currentPath !== item.path && regularFile(join(checkoutRoot, 'apps/api', item.path))) {
        throw new Error('Legacy file unexpectedly exists at both paths: ' + item.path);
      }
    }

    const isSource = item.path.startsWith('src/');
    if (isSource) {
      counters.sourceFiles++;
      counters[item.at_audit === 'unchanged' ? 'sourceUnchanged' : 'sourceAdapted']++;
    } else {
      counters.testFiles++;
      counters[item.at_audit === 'unchanged' ? 'testUnchanged' : 'testAdapted']++;
    }
  }

  const audit = inventory.historical_snapshot;
  for (const [key, expected] of [
    ['source_files', counters.sourceFiles],
    ['test_files', counters.testFiles],
    ['src_unchanged', counters.sourceUnchanged],
    ['src_adapted', counters.sourceAdapted],
    ['test_unchanged', counters.testUnchanged],
    ['test_adapted', counters.testAdapted],
    ['prisma_schemas_unchanged', 10],
    ['prisma_migration_files_unchanged', 25],
  ]) {
    if (audit?.[key] !== expected) {
      throw new Error('Migration snapshot count mismatch: ' + key);
    }
  }

  if (
    counters.sourceFiles !== 302 ||
    counters.testFiles !== 48 ||
    counters.sourceRetired !== retiredAuthenticationBarrels.size
  ) {
    throw new Error('Unexpected legacy source/test coverage');
  }

  return counters;
}

export function inspectCutoverArtifacts(checkoutRoot) {
  const files = REQUIRED_ARTIFACTS.map((path) => ({
    path,
    present: regularFile(join(checkoutRoot, path)),
  }));
  const staging = STAGING_BLOCKERS.map((path) => ({
    path,
    present: regularFile(join(checkoutRoot, path)),
  }));
  return {
    files,
    staging,
    missingRequired: files.filter((item) => !item.present).map((item) => item.path),
    missingStaging: staging.filter((item) => !item.present).map((item) => item.path),
  };
}

export function buildReadinessReport(inventory, checkoutRoot) {
  const counts = verifySourceInventory(inventory, checkoutRoot);
  const artifacts = inspectCutoverArtifacts(checkoutRoot);
  // This is a read-only REPOSITORY audit, never production authorization.
  // Passing local checks cannot prove deployed digest identity, staging
  // compatibility, external backup restorability or human approval.
  return {
    status: 'NO_GO',
    auditKind: 'repository-cutover-preflight',
    legacyCommit: inventory.legacy_commit,
    monorepoAuditCommit: inventory.monorepo_commit,
    counts,
    artifacts,
    requiredOperatorEvidence: CUTOVER_GATES,
    releaseApprovalGranted: false,
  };
}

export function renderMarkdown(report) {
  const missingStaging =
    report.artifacts.missingStaging.length === 0
      ? 'None absent from the repository (manual successful runs still required)'
      : report.artifacts.missingStaging.map((path) => '- ' + path).join('\n');
  const missingRequired =
    report.artifacts.missingRequired.length === 0
      ? 'None'
      : report.artifacts.missingRequired.map((path) => '- ' + path).join('\n');

  return [
    '### API migration audit — production NO-GO',
    '',
    'Legacy API commit: ' + report.legacyCommit,
    'Monorepo audit commit: ' + report.monorepoAuditCommit,
    '',
    '- Imported source paths: ' + report.counts.sourceFiles,
    '  (historically unchanged: ' +
      report.counts.sourceUnchanged +
      '; adapted: ' +
      report.counts.sourceAdapted +
      ')',
    '- Current source files: ' + (report.counts.sourceFiles - report.counts.sourceRetired),
    '- Reviewed retired re-export-only source paths: ' + report.counts.sourceRetired,
    '- Imported test paths: ' + report.counts.testFiles,
    '  (historically unchanged: ' +
      report.counts.testUnchanged +
      '; adapted: ' +
      report.counts.testAdapted +
      ')',
    '- Original Prisma schemas: 10; migration files: 25',
    '',
    '**Required repository artifacts missing:**',
    '',
    missingRequired,
    '',
    '**Staging/release review workflows not yet migrated:**',
    '',
    missingStaging,
    '',
    '**Human-reviewed evidence still required before any cutover:**',
    '',
    ...report.requiredOperatorEvidence.map((gate) => '- ' + gate.label),
    '',
    '**Decision: NO-GO.** This automated report NEVER approves production',
    'deployment, database migrations, archival of the standalone repository,',
    'or operational handover.',
    '',
  ].join('\n');
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--report', '--require-ready'].includes(args[0])) {
    throw new Error('Usage: node scripts/api-migration-readiness.mjs --report|--require-ready');
  }
  const manifest = JSON.parse(
    readFileSync(join(root, 'apps/api/migration-source-inventory.json'), 'utf8'),
  );
  const report = buildReadinessReport(manifest, root);
  if (args[0] === '--report') {
    process.stdout.write(renderMarkdown(report));
    return;
  }
  throw new Error(
    'Production cutover is not authorized; require signed GHCR, staging rollback and operator approval',
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(
      error instanceof Error ? error.message + '\n' : 'Migration audit failed\n',
    );
    process.exitCode = 1;
  }
}
