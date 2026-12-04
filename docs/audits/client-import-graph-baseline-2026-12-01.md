# Client import graph baseline — F01.2

Reviewed [main `a9b6f0a3`](https://github.com/sauron9521/gym-platform/commit/a9b6f0a39aed2952ff4dfdfff2e477570aa841c2) on 2026-12-01. Owner tracking: [#1006](https://github.com/sauron9521/gym-platform/issues/1006), with workspace policy in [ADR-006](../architecture/adr-006-shared-package-boundaries.md) and client slice policy in [ADR-011](../architecture/adr-011-client-fsd-boundaries.md).

## Measured source graph

Used the pinned Dependency Cruiser 18.9.0 and a frozen install. The required workspace command used its existing configuration. Each diagnostic run used a single client's `src/` root, its own `tsconfig.json`, and the conditional exports approach from the [SA03d resolver experiment](../development/dependency-cruiser-pilot.md#sa03d--resolver-promotion-readiness-920). External dependency targets remain visible without walking into `node_modules`. The ten profiles cover Next server and browser for each of four apps, plus Expo native and web for Mobile.

| Application | Owned modules | Outgoing records | Intra-app alias | Intra-app relative | Intra-app type-only | Unresolved, required graph → client profile |
| ----------- | ------------: | ---------------: | --------------: | -----------------: | ------------------: | ------------------------------------------: |
| Athlete     |           169 |              791 |             182 |                233 |                  43 |                                     235 → 0 |
| Trainer     |            36 |              133 |              37 |                 19 |                   1 |                                      59 → 0 |
| Admin       |            23 |               85 |              30 |                 11 |                   1 |                                      39 → 0 |
| Website     |            52 |              152 |              71 |                 15 |                   1 |                                      89 → 0 |
| Mobile      |           149 |              672 |             250 |                127 |                  55 |                                     282 → 0 |

The two profiles for each app have the same counts and original source/specifier pairs. Resolved destinations can vary. Athlete's two Lucide imports resolve to different package builds. Expo web selects the web token storage, draft storage and UI provider variants. These profiles do not reproduce Next's RSC graph or the complete Metro build.

Counts are Dependency Cruiser records, including colocated tests and pre-compilation types. Modules count all tracked owned graph nodes, including CSS. An intra-app target must resolve to an owned node. Classify alias versus relative by the original specifier. An import path recorded once for a type and once for a value contributes two records. The type column is a subset of alias and relative records. The required workspace graph had 570 unresolved app-alias records across the five clients and zero unresolved relative records; using the per-app configuration resolved all records in these client profiles. The difference measures resolver coverage.

The required workspace graph check passed with zero named application imports, zero recorded relative workspace violations and zero configured graph errors. The five client profiles also reported zero resolved app-to-app edges. Package-to-app checks remain in the required workspace graph, which includes packages and tooling as entry roots.

## Layer and slice observations

Production counts exclude test files as either end of an edge. Upward means a resolved import to a higher layer in ADR-011. App-local `i18n` and root framework files have no FSD layer rank. A peer record joins two distinct slices in the same ranked layer. A deep feature record comes from outside the destination feature and targets a file other than a root `index`, `server` or `client` entrypoint.

| Application | Upward | Peer records (value / type) | Deep feature records (value / type) |
| ----------- | -----: | --------------------------: | ----------------------------------: |
| Athlete     |      0 |                       3 / 0 |                              41 / 0 |
| Trainer     |      0 |                       0 / 0 |                               8 / 0 |
| Admin       |      0 |                       0 / 0 |                               7 / 0 |
| Website     |      0 |                       1 / 0 |                               0 / 0 |
| Mobile      |      0 |                      38 / 4 |                            111 / 11 |

Peer records and deep feature records can overlap. Route composition through a deep feature path is counted as a public-entrypoint adoption candidate. The counts do not set a refactor quota or establish a behavior defect.

- Athlete has both alias and relative peer references. The [workout exercise picker](../../apps/athlete/src/features/workouts/ui/workout-exercise-picker.tsx) imports the Exercises query through an alias. The [program exercise form](../../apps/athlete/src/features/training-programs/ui/add-program-exercise-form.tsx) reaches the same query through a relative path. Use both forms to evaluate resolver parity in F01.3.
- Trainer and Admin findings are deep feature entrypoints consumed by routes or widgets. Confirm intended exports before choosing a pilot.
- Website's [site footer](../../apps/website/src/widgets/layout/ui/site-footer.tsx) imports the analytics widget directly. Review the composition owner when that edge is selected.
- Mobile accounts for 42 peer records. Classify shared account-context consumers, including [progress queries](../../apps/mobile/src/features/progress/model/workout-summary-query.ts), before placing a public boundary around the existing Auth ownership.

## Cycles and profile differences

Computed strongly connected components using resolved, intra-app file edges. A component counts if it contains multiple files or one self-edge. Repeated after removing type-only records, so any remaining edge represents a possible value import rather than an observed evaluation order. Including colocated tests does not change the component list.

- All Next profiles show zero cyclic components in both projections.
- Mobile native and web both show the same mixed Auth cycle observed in [SA01b](architecture-source-graph-baseline-2026-11-30.md). [Auth context](../../apps/mobile/src/features/auth/model/auth-context.tsx) imports the lifecycle hooks as values. The [lifecycle module](../../apps/mobile/src/features/auth/model/use-auth-lifecycle.ts) imports only the `Account` type on the return edge.
- The Expo web diagnostic adds one type-only self-edge. It applies runtime suffix precedence to an import of `EncryptedOfflineDraftStorage` from [the web adapter](../../apps/mobile/src/features/workouts/model/encrypted-draft-storage.web.ts). TypeScript's resolver with the actual Mobile config points this import at [the base module](../../apps/mobile/src/features/workouts/model/encrypted-draft-storage.ts). Mobile typecheck passed. Preserve this case as a resolver parity fixture candidate.
- Both Mobile profiles have zero cyclic components after removing type-only imports. These counts cover scanned app files, including files that may be unreachable in one runtime profile. Bundle and device verification remain separate.

## Reproduce

Use the reviewed revision and a frozen install. Generate Prisma before running the full workspace check. The following commands write raw JSON into a temporary directory. For each client profile use the condition names, alias fields and extensions below.

| Profile      | Conditions                             | Alias fields | Extension order                       |
| ------------ | -------------------------------------- | ------------ | ------------------------------------- |
| Next server  | import, node, default                  | none         | Dependency Cruiser default            |
| Next browser | import, browser, default               | browser      | Dependency Cruiser default            |
| Expo native  | import, require, react-native, default | none         | `.native` before each plain extension |
| Expo web     | import, browser, default               | browser      | `.web` before each plain extension    |

```bash
pnpm --filter @ovranto/api db:generate
pnpm architecture:cruise:boundaries
graph_dir=$(mktemp -d)
```

Set `app` to one of athlete, trainer, admin, website or mobile. Use server/browser for Next and native/expo-web for Mobile. Run the config and graph commands for each pair.

```bash
app=mobile
profile=expo-web
node - "$graph_dir/config.cjs" "$app" "$profile" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const base = require(path.resolve('.dependency-cruiser.cjs'));
const [output, app, profile] = process.argv.slice(2);
const browser = profile === 'browser' || profile === 'expo-web';
const platform = profile === 'expo-web' ? 'web' : profile === 'native' ? 'native' : '';
const suffixes = ['.ts', '.tsx', '.js', '.jsx', '.json', '.mjs', '.cjs'];
const conditionNames = browser ? ['import', 'browser', 'default']
  : platform ? ['import', 'require', 'react-native', 'default'] : ['import', 'node', 'default'];
const options = {
  ...base.options,
  tsConfig: { fileName: 'apps/' + app + '/tsconfig.json' },
  enhancedResolveOptions: {
    exportsFields: ['exports'],
    conditionNames,
    aliasFields: browser ? ['browser'] : [],
    ...(platform ? { extensions: suffixes.flatMap((ext) => ['.' + platform + ext, ext]) } : {}),
  },
  exclude: {
    path: '^(?:apps|packages|tooling)/[^/]+/(?:\\.next|\\.expo|dist|build|coverage|generated)(?:/|$)|^apps/api/src/infra/database/generated(?:/|$)|^packages/api-client/src/generated(?:/|$)',
  },
};
fs.writeFileSync(output, 'module.exports = ' + JSON.stringify({ ...base, options }));
JS
pnpm exec depcruise --config "$graph_dir/config.cjs" --output-type json \
  "apps/$app/src" > "$graph_dir/$app-$profile.json"
```

Count outgoing dependencies of resolved owned modules using `modules[].dependencies[]`. Use `module` for the original specifier, `resolved` for the target, `couldNotResolve` for misses and `dependencyTypes` to separate type-only records. For the required graph, read the JSON graph through `inspectWorkspaceImports()` in [the existing workspace checker](../../scripts/dependency-cruiser-workspace-imports.mjs). To reproduce the production projection, exclude endpoints under `test/`, `tests/`, `e2e/` and filenames ending in `.spec.*` or `.test.*`. Compare strongly connected components with and without edges tagged `type-only`.

## Follow-up

F01.3 should compare how the candidate tools represent the alias/relative twins in Athlete and the two Mobile type-edge cases, including reporting cost and interaction with existing checks. Choose a tool with the owner before enabling any new enforcement. Retake the baseline against the reviewed pilot base in F01.4.
