# Client architecture tooling evaluation — F01.3

Reviewed [main `810a0e0f`](https://github.com/sauron9521/gym-platform/commit/810a0e0f39d3176fb7d61aadc36832c931d4c440) on 2026-12-01. This is the report-only comparison under [#1006](https://github.com/sauron9521/gym-platform/issues/1006). The five client roots and their configurations match the [F01.2 baseline](client-import-graph-baseline-2026-12-01.md). [ADR-011](../architecture/adr-011-client-fsd-boundaries.md) defines the app-local boundaries. [ADR-006](../architecture/adr-006-shared-package-boundaries.md) owns the workspace policy.

## Tools and results

Ran [Steiger 0.10.0](https://www.npmjs.com/package/steiger/v/0.10.0) with the [FSD plugin 0.8.2](https://www.npmjs.com/package/@feature-sliced/steiger-plugin/v/0.8.2) and its recommended rules on each client's `src` from that app's working directory. Installed the two pinned packages in a disposable directory with lifecycle scripts disabled. Ran the repository's Dependency Cruiser 18.9.0 with temporary F01.2 resolver profiles and advisory rules for peer imports, upward imports and cycles. The timed profiles used Next server for the four Next apps and Expo web for Mobile.

| App       | Steiger peer or upward | Steiger public entrypoint missing / sidestepped | All Steiger diagnostics | Dependency Cruiser peer pairs | Dependency Cruiser cycle warnings, all / value-only |
| --------- | ---------------------: | ----------------------------------------------: | ----------------------: | ----------------------------: | --------------------------------------------------: |
| Athlete   |                      3 |                                        12 / 122 |                     138 |                             3 |                                               0 / 0 |
| Trainer   |                      0 |                                          6 / 32 |                      38 |                             0 |                                               0 / 0 |
| Admin     |                      0 |                                          3 / 15 |                      18 |                             0 |                                               0 / 0 |
| Website   |                      1 |                                           6 / 9 |                      17 |                             1 |                                               0 / 0 |
| Mobile    |                     42 |                                        15 / 131 |                     194 |                            41 |                                               2 / 0 |
| **Total** |                 **46** |                                    **42 / 309** |                 **405** |                        **45** |                                           **2 / 0** |

All five Steiger runs returned exit 1 with JSON diagnostics. Steiger's sidestep rule covers other slices and Shared segments, so its counts are broader than the F01.2 cross-feature inventory. Default structural reports also include slice significance and segment naming. Treat them as advisory under OVRANTO's optional-layer policy. Dependency Cruiser's summary emits one warning for the two Mobile records between `notification-open.ts` and `account-capabilities.ts`, which include a value import and a type-only import. The raw graph retains both records. Its upward rules returned zero findings on the existing client code.

Three timed rounds used installed dependencies, identical source roots and JSON output with startup included. Median wall time for the five serial scans was **4.90 s for Steiger** (4.86–4.92 s) and **5.25 s for Dependency Cruiser** (5.21–5.26 s). The commands scan different rule sets. The 0.35 s difference is a local observation. The additional Steiger installation used 64 package-tree entries and 47 MiB in the disposable npm directory. The existing Dependency Cruiser requires no additional workspace dependency. These timings exclude install and CI scheduling.

## Observed rule coverage

Tested temporary positive and negative files for each case below. Source files were inspected statically. The test modules were never imported as application code.

| Case                                                                                        | Steiger recommended rules                                                                                                                                                               | Dependency Cruiser advisory rules                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public import from a route and deep peer imports via alias, relative path and `import type` | Allowed the route importing the public API. Reported all three deep peer imports as forbidden and as public-entrypoint bypasses. Reported both real Athlete Exercises import spellings. | Peer rule reported all three peer imports. A separate rule scoped to the target slice reported all three private-entrypoint uses and allowed the public import.                                                                                                                                  |
| Shared-to-app alias and relative import                                                     | Reported both.                                                                                                                                                                          | Reported both.                                                                                                                                                                                                                                                                                   |
| Upward import from the approved `views` and `screens` folders                               | The recommended rules left both synthetic edges unreported.                                                                                                                             | The explicit ADR-011 layer order reported both.                                                                                                                                                                                                                                                  |
| Mixed Auth-style cycle, value-only control and overlapping mixed/value cycles               | The recommended rules did not report cycles in these fixtures.                                                                                                                          | The all-edge rule reported mixed and value cycles. A rule with `dependencyTypesNot` and `viaOnly.dependencyTypesNot` set to `type-only` reported the value-only control and the value cycle in the overlapping fixture. It excluded the mixed Auth cycle and the Mobile web type-only self-edge. |
| Client entry importing a same-slice server module                                           | No diagnostic in the tested rules.                                                                                                                                                      | The file graph can expose the dependency. A targeted rule and a framework build would be needed to validate a server/client policy.                                                                                                                                                              |

The [Steiger rule guidance](https://github.com/feature-sliced/steiger/blob/master/packages/steiger-plugin-fsd/src/no-public-api-sidestep/README.md) describes its wider public-entrypoint policy. See [Dependency Cruiser cycle rule options](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md#circular) for its cycle filters. Retain file-level graph analysis from F01.2 when interpreting cycle findings.

## Relationship to existing checks

- The [shared-layer ESLint rule](../development/frontend-fsd-boundaries.md) continues to enforce the current alias patterns immediately. An ESLint stdin probe in Athlete's `src/shared/api` reported both the layer alias and legacy `@/` import. The equivalent relative import fell outside that rule.
- The [required workspace graph](../development/dependency-cruiser-pilot.md) owns app-to-app, package-to-app and cross-workspace import checks. The current command passed, along with 49 existing workspace-boundary fixtures across four test files. App-local advisory checks use the same tool with each app's resolver profile.
- The [Knip report](../development/tooling-audit.md) ran with its existing settings and generated diagnostics for files, exports, types, unlisted imports and binaries. Its purpose is dependency and unused-code review. Retain it independently and verify actual consumers before removing an export.

## Proposal for owner approval

Use **the pinned Dependency Cruiser** for **F01.4**, with one report-only import rule scoped to the **Athlete Exercises** public boundary. Keep Steiger as an optional audit candidate. Revisit it when a dedicated structural audit justifies extra tooling and the approved `views` and `screens` behavior has been tested.

The scoped rule found **five** existing incoming deep-path records to Exercises. Include the workout picker and the training-program form, plus the list, create and details pages. Both picker consumers use the same browser query and error class. The three routes render client UI while keeping their server-side route composition.

Deliver the full slice and its five consumers in one reviewable PR after approval. Review the graph before turning any module into a public export. Expose only the browser-facing API needed by those consumers, preserve query keys and authentication behavior, and keep internal imports direct. Cover public imports, deep alias and relative imports, type-only imports, and a server-to-client composition build in the pilot. Retain the existing ESLint, workspace and Knip checks. The pilot result should report its remaining edges and timing before any wider rollout. Later PRs can migrate a whole reviewed slice and its callers together under F01.5. F01.6 owns CI enforcement and exception expiration.

## Reproduce

From the reviewed worktree, generate Prisma and run the existing workspace checks. For the Steiger trial, use a separate temporary package directory and a config importing the plugin's recommended rule set:

```bash
repo=$(pwd)
probe=$(mktemp -d)
printf '%s\n' '{"name":"ovranto-f013-probe","private":true,"type":"module"}' > "$probe/package.json"
npm install --prefix "$probe" --ignore-scripts --no-audit --no-fund --save-exact \
  steiger@0.10.0 @feature-sliced/steiger-plugin@0.8.2
cat > "$probe/steiger.config.mjs" <<'JS'
import { defineConfig } from 'steiger';
import fsd from '@feature-sliced/steiger-plugin';

export default defineConfig([...fsd.configs.recommended]);
JS
app=athlete
(cd "$repo/apps/$app" && "$probe/node_modules/.bin/steiger" \
  --config "$probe/steiger.config.mjs" --reporter json ./src)
```

Use [F01.2's temporary Dependency Cruiser config](client-import-graph-baseline-2026-12-01.md#reproduce) and append advisory rules to its `forbidden` array. A peer rule captures the layer and slice from `from.path` and matches the same layer with a different slice path. The upward rules compare the destination with the higher layers in ADR-011. The short target rule tested on Athlete uses:

```js
{
  name: 'f013-pilot-public-entrypoint',
  severity: 'warn',
  from: { path: '^apps/athlete/src/', pathNot: '^apps/athlete/src/features/exercises/' },
  to: {
    path: '^apps/athlete/src/features/exercises/',
    pathNot: '^apps/athlete/src/features/exercises/(?:index|client|server)\\.[cm]?[jt]sx?$',
  },
}
```

Use `to.circular: true` for the broad cycle comparison. For the value-only trial, add both `to.dependencyTypesNot` and `to.viaOnly.dependencyTypesNot` with `['type-only']`. Collect `summary.violations` from the JSON report and use the raw edges for record counts. No repository dependency, CI job, rule or production file was changed by this evaluation.
