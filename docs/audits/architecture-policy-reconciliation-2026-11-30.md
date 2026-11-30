# Architecture policy reconciliation — 2026-11-30 (SA01d)

Reviewed main: [ada08b6e](https://github.com/sauron9521/gym-platform/commit/ada08b6ed35e4554a2f54a03e5a3d1541806bbb8). Owner: [#918](https://github.com/sauron9521/gym-platform/issues/918). Complements [SA01a](architecture-composition-baseline-2026-11-30.md), [SA01b](architecture-source-graph-baseline-2026-11-30.md), [SA01c](architecture-runtime-inventory-2026-11-30.md) and [AG01–AG10](../product-strategy/architecture-governance-strategy-v1.md). Frozen offline installation in an isolated worktree. This is evidence reconciliation, not a change to enforcement.

## Tool ownership and actual gates

| Tool or check                             | Responsibility and scope                                                                                            | Disposition                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Dependency Cruiser combined graph wrapper | Resolved path rules plus original specifier checks for exact named app imports and cross-workspace relative imports | Required tooling-contracts CI step; one graph, not two scanners    |
| Dependency Cruiser src-only command       | Filtered source graph and declared forbidden rules                                                                  | Local diagnostic; different scope from combined wrapper            |
| Workspace manifest guard                  | Duplicate/missing names, all dependency fields, shared package cycles and datetime ownership                        | Existing manifest checker and fixture tests; local CLI passes      |
| API structural AST guard                  | Feature layout, controller ownership and composition                                                                | API-selected CI step                                               |
| API feature dependency AST guard          | Cross-feature imports, runtime and Nest cycles, provider visibility and opted-in inner layers                       | API-selected CI step; preserves type-only distinction              |
| ESLint Next and Mobile                    | Shared-layer restricted import patterns; Next covers old and new aliases, Mobile legacy aliases                     | Existing lint and frontend fixture contracts; not a full FSD graph |
| TypeScript                                | Compile-time types and configured resolution                                                                        | Existing typecheck; not a replacement for architecture policies    |
| Knip                                      | Unused/unlisted files, symbols and dependencies                                                                     | Advisory report in tooling audit workflow; no automatic removals   |

The combined wrapper invokes the graph without include-only and evaluates graph errors as well as the two original-specifier predicates. Root tooling tests and Markdown lint execute in CI independently of the API-selected checks. Do not infer a new mandatory gate from an available local command. See [tooling audit](../development/tooling-audit.md).

## Resolved graph parity experiment

The existing combined workspace graph produced 1918 modules, 5811 dependency records, 1590 unresolved records, zero graph errors, zero named application findings and zero cross-workspace relative findings. All 71 Core-origin records whose original specifier starts with #src/core/ were unresolved. These include test sources; they are not the 45 non-test Core records from SA01b. The filtered SA01b graph omits unresolved targets outside its include filter.

A temporary untracked configuration extending the checked-in rules with options.tsConfig.fileName set to apps/api/tsconfig.json was used for an API-only graph. The resulting graph had 606 modules, 2150 records, 14 unresolved records and all 71 of the Core-alias records resolved. Scope differs from the combined monorepo graph, so total counts are not a like-for-like comparison.

The candidate graph exposed 81 error-severity rule records:

- 71 no-relative-cross-feature-api-imports records. Every original specifier is a #src/core/ alias, not a relative import. The rule matches resolved paths and dependency type local, which also describes resolved aliases.
- 10 no-inward-to-api-interface-imports records, all originating in apps/api/src/common/rate-limit/endpoint-policies.spec.ts. This existing test imports audience controllers to verify endpoint throttling policies; classify the test dependency deliberately instead of treating it as a runtime edge.

The JSON CLI returned zero while the report summary contained 81 errors and advisedExitCode 81. Inspect the summary; do not use the raw process exit as a passing assertion. The existing combined wrapper explicitly checks the summary.

Resolver adoption is **NO-GO** in this slice. Under #920 and NM05, compare the same source scope, preserve the actual relative-import prohibition with original-specifier parity, distinguish intentional test coverage from runtime direction, and exercise negative fixtures before enforcing a candidate resolver. Keep existing AST checks authoritative. Do not silently exclude all tests, add blanket exceptions or adopt a second scanner.

## Explicit allowances and diagnostic scope

| Existing policy location         | Observed allowance or boundary                                                     | Follow-up                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| API feature dependency guard     | General services/types, module and public-api paths; provider export/import checks | #919 / N10 migration, not per-import owner waivers                       |
| API inner-layer guard            | trainer-athletes, training-programs, workouts opt-in set                           | #920 expand only with fixtures and reviewed scope                        |
| Dependency Cruiser configuration | No traversal of node_modules; generated, build, cache and coverage exclusions      | Preserve and document graph scope; compare resolution before enforcement |
| Knip ignoreFiles                 | tooling/vitest/node.d.mts                                                          | Preserve explicit diagnostic ignore, review with #711                    |
| Knip ignoreDependencies          | API @prisma/client and Mobile expo-updates                                         | Keep until generated/native use is verified                              |
| Knip Playwright integration      | Admin and Athlete plugin disabled; explicit config and E2E entry globs             | Preserve discovery coverage, not a security exception                    |
| Knip explicit entries            | API main, OpenAPI exporter and browser seed; api-client contract test              | Preserve build/test entrypoints                                          |
| Next/Mobile lint                 | Shared TS/TSX alias restrictions, framework/build ignores                          | #1006 / NM07; no claim of complete FSD enforcement                       |

These are configuration and scope observations, not newly authorized exceptions. Security exceptions remain separate. No broad waiver or automatic allowlist growth is approved.

## Knip diagnostic result

After local Prisma generation, the existing non-blocking report produced 2 unused-file candidates, 2 unlisted dependency records, 1 unlisted binary, 10 unused exported value records and 7 unused type symbols across 6 files. No unused dependency records or unresolved records were reported in its JSON output.

Examples: the two Alertmanager fixture files, expo-system-ui in Mobile app configuration, k6 in the performance script, openssl in the staging mail script, and two exported account capability types from the Users public API. CLI tools, native config, fixtures and stable public types need consumer and operational verification. None of these findings grants permission to remove a file, dependency or symbol. Reuse #711, #370, #919 and owning issues.

## Reproduction and verification

From the pinned checkout with frozen dependencies:

```bash
pnpm --filter @gym/api db:generate
pnpm knip:report --reporter json --output-file json=/tmp/sa01d-knip.json
node scripts/check-workspace-boundaries.mjs
pnpm --filter @gym/api architecture:check
pnpm --filter @gym/api architecture:deps
pnpm --filter @gym/api test:architecture
```

The combined graph counts use the existing exported inspectWorkspaceImports function in scripts/dependency-cruiser-workspace-imports.mjs. Count dependency array entries, couldNotResolve flags and original module specifiers. For the API-only experiment, extend the existing config in a temporary file outside the repository, preserve every forbidden rule and option, add tsConfig.fileName as above, and run depcruise with that config, JSON output and apps/api/src as the entry root. Inspect summary.violations by rule name, from and unresolvedTo. No permanent configuration or scanner was added.

Local manifest/combined graph and API guards passed. API architecture tests 115/115. Nine existing root tooling fixture suites covering workspace checks, dependency-cruiser pilot/parity/syntax/named/relative/combined checks, frontend boundaries and Knip/Turbo contracts passed 89/89. Knip completed in advisory mode, not a strict clean report.

SA01 remains open for cumulative baseline acceptance, owner reconciliation and any remaining explicitly scoped evidence. Runtime acceptance, scalability tests and release decisions stay independent. No source, CI, dependency or infrastructure change.
