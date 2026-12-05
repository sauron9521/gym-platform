import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'vitest';
import { clientBoundaryConfig, clientProfiles } from '../tooling/config/client-boundaries.mjs';
import {
  cruiseClient,
  inspectClientGraph,
  stalePeerContracts,
  validatePeerContracts,
} from './client-boundaries.mjs';

const repository = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, repository), 'utf8');
const contracts = JSON.parse(read('tooling/config/client-peer-contracts.json'));

function fixture(app, runtime, files, approved = []) {
  const root = mkdtempSync(join(tmpdir(), 'ovranto-client-gate-'));
  const prefix = 'apps/' + app + '/';
  try {
    const inputs = {
      [prefix + 'tsconfig.json']: JSON.stringify({
        compilerOptions: {
          paths: {
            '@/*': ['./src/*'],
            '@features/*': ['./src/features/*'],
            '@widgets/*': ['./src/widgets/*'],
          },
        },
      }),
      ...Object.fromEntries(
        Object.entries(files).map(([name, source]) => [prefix + 'src/' + name, source]),
      ),
    };
    for (const [name, content] of Object.entries(inputs)) {
      const target = join(root, name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
    const config = clientBoundaryConfig(app, runtime);
    const graph = cruiseClient(root, config, app);
    return { graph, ...inspectClientGraph(graph, config, app, validatePeerContracts(approved)) };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('all ten runtime profiles promote only scoped public rules and enforce own barrels, direction, resolution and cycles', () => {
  assert.equal(clientProfiles.length, 10);
  assert.equal(new Set(clientProfiles.map(({ app, runtime }) => app + '/' + runtime)).size, 10);
  for (const { app, runtime } of clientProfiles) {
    const config = clientBoundaryConfig(app, runtime);
    const publicRules = config.forbidden.filter(({ name }) => name.endsWith('-public-entrypoint'));
    assert.ok(publicRules.length);
    assert.equal(
      publicRules.length,
      config.forbidden.filter(({ name }) => name.endsWith('-no-own-entrypoint')).length,
    );
    assert.ok(config.forbidden.every(({ severity }) => severity === 'error'));
    assert.equal(config.options.tsConfig.fileName, 'apps/' + app + '/tsconfig.json');
  }
  assert.throws(() => clientBoundaryConfig('mobile', 'server'), /Unknown client profile/);
});

const athleteFiles = {
  'features/workouts/index.ts': "export { value } from './model/private';",
  'features/workouts/model/private.ts': 'export const value = 1; export type Value = number;',
  'widgets/dashboard/index.ts': "export { dashboard } from './ui/screen';",
  'widgets/dashboard/ui/screen.ts':
    "import { value } from '@features/workouts'; export const dashboard = value;",
  'app/page.ts': "export { dashboard } from '@widgets/dashboard';",
};

for (const runtime of ['server', 'browser']) {
  test(
    'Athlete ' +
      runtime +
      ' resolves exact public surfaces and rejects alias, relative, type, dynamic and own-entrypoint private imports',
    () => {
      const allowed = fixture('athlete', runtime, athleteFiles);
      assert.deepEqual(allowed.violations, []);
      const bad = fixture('athlete', runtime, {
        ...athleteFiles,
        'app/deep.ts': "export { value } from '@features/workouts/model/private';",
        'app/relative.ts': "export { value } from '../features/workouts/model/private';",
        'app/type.ts': "export type { Value } from '@/features/workouts/model/private';",
        'app/dynamic.ts': "export const load = () => import('@features/workouts/model/private');",
        'app/widget.ts': "export { dashboard } from '@widgets/dashboard/ui/screen';",
        'features/workouts/model/own.ts': "export { value } from '@features/workouts';",
        'shared/upward.ts': "export { dashboard } from '../widgets/dashboard';",
        'i18n/upward.ts': "export type { Value } from '../features/workouts/model/private';",
        'shared/missing.ts': "export { missing } from './not-present';",
        'shared/a.ts': "export { b } from './b'; export const a = 1;",
        'shared/b.ts': "export { a } from './a'; export const b = 1;",
        'features/unregistered/model.ts': 'export const value = 1;',
        'features/index.ts': 'export const globalBarrel = 1;',
      });
      const violations = bad.violations.join('\n');
      for (const file of ['deep.ts', 'relative.ts', 'type.ts', 'dynamic.ts', 'widget.ts'])
        assert.match(
          violations,
          new RegExp('public-entrypoint: .*' + file.replace('.', '\\.') + ' ->'),
        );
      assert.match(violations, /no-own-entrypoint: .*own\.ts ->/);
      assert.match(violations, /no-upward-shared: .*shared\/upward\.ts ->/);
      assert.match(violations, /no-upward-shared: .*i18n\/upward\.ts ->/);
      assert.match(violations, /no-unresolved-source-imports: .*missing\.ts ->/);
      assert.match(violations, /no-circular-source-imports: .*shared\/[ab]\.ts ->/);
      assert.match(violations, /unregistered-slice: .*features\/unregistered\/model\.ts/);
      assert.match(violations, /unregistered-slice: .*features\/index\.ts/);
      assert.ok(bad.graph.summary.error > 0);
    },
    30000,
  );
}

for (const runtime of ['native', 'web']) {
  test(
    'Mobile ' +
      runtime +
      ' exact peer contract preserves type-only boundary and rejects expansion or escalation',
    () => {
      const base = 'apps/mobile/src/';
      const from = base + 'features/workouts/model/use.ts';
      const to = base + 'features/auth/capabilities.ts';
      const approved = [{ from, to, kind: 'type', reason: 'verified-session' }];
      const files = {
        'features/auth/capabilities.ts':
          'export const capability = true; export type Capability = boolean;',
        'features/workouts/model/use.ts':
          "export type { Capability } from '@/features/auth/capabilities';",
        'features/workouts/index.ts': "export type { Capability } from './model/use';",
        'app/page.ts': "export type { Capability } from '@/features/workouts';",
      };
      const ok = fixture('mobile', runtime, files, approved);
      assert.deepEqual(ok.violations, []);
      assert.equal(ok.seen.size, 1);
      const bad = fixture(
        'mobile',
        runtime,
        {
          ...files,
          'features/workouts/model/use.ts':
            "export { capability } from '@/features/auth/capabilities'; export type { Capability } from '@/features/auth/capabilities';",
          'features/workouts/model/other.ts':
            "export type { Capability } from '@/features/auth/capabilities';",
          'screens/home/index.ts': 'export const screen = 1;',
          'features/workouts/model/upward.ts': "export { screen } from '@/screens/home';",
        },
        approved,
      );
      assert.ok(
        bad.violations.some(
          (x) => x.startsWith('unapproved-peer:') && x.includes('use.ts') && x.endsWith('(value)'),
        ),
      );
      assert.ok(
        bad.violations.some(
          (x) => x.startsWith('unapproved-peer:') && x.includes('other.ts') && x.endsWith('(type)'),
        ),
      );
      assert.ok(bad.violations.some((x) => x.includes('no-upward-features')));
    },
    30000,
  );
}

test('ratchet has reviewed exact records, rejects duplicates and non-peer allowances', () => {
  const approved = validatePeerContracts(contracts);
  const counts = Object.groupBy(contracts, ({ from }) => from.split('/')[1]);
  for (const [app, entries] of Object.entries(counts)) {
    assert.ok(entries.length <= { athlete: 3, mobile: 42, website: 1 }[app], app);
  }
  const sample = {
    from: 'apps/athlete/src/features/workouts/model/example.ts',
    to: 'apps/athlete/src/features/exercises/client.ts',
    kind: 'value',
    reason: 'exercise-catalog',
  };
  const sampleApproved = validatePeerContracts([sample]);
  assert.deepEqual(stalePeerContracts(approved, new Set(approved.keys())), []);
  assert.equal(stalePeerContracts(sampleApproved, new Set()).length, 1);
  assert.throws(() => validatePeerContracts([sample, sample]), /Invalid or duplicate/);
  assert.throws(
    () => validatePeerContracts([{ ...sample, to: 'apps/athlete/src/shared/foo.ts' }]),
    /Invalid or duplicate/,
  );
});

test('required tooling job runs the client gate without an affected-scope condition', () => {
  const workflow = read('.github/workflows/ci.yml');
  const tooling = workflow.split('  tooling-contracts:\n')[1].split('\n  mobile-ios-dev-linux:')[0];
  assert.match(
    tooling,
    /\n      - name: Enforce client public entrypoints and layer boundaries\n        run: pnpm architecture:cruise:clients\n/,
  );
  assert.match(workflow, /TOOLING_CONTRACTS_RESULT: \$\{\{ needs\.tooling-contracts\.result \}\}/);
  assert.match(workflow, /test "\$TOOLING_CONTRACTS_RESULT" = success/);
  assert.equal(
    JSON.parse(read('package.json')).scripts['architecture:cruise:clients'],
    'node scripts/client-boundaries.mjs',
  );
});
