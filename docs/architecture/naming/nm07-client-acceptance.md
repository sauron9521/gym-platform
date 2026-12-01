# NM07 — Client naming and FSD boundary acceptance

Reviewed [main `66f98c97`](https://github.com/sauron9521/gym-platform/commit/66f98c97cc40f4cea882c41f97585a2c4e3e9e25), 2026-12-01. This is a scoped technical acceptance of the completed F01.1–F01.6 client boundary work under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), N05/N09/N10 and [ADR-011](../adr-011-client-fsd-boundaries.md). It is not blanket acceptance of every frontend convention or F01–F10 product implementation.

## Merged implementation and CI evidence

All 11 PRs are merged. Exact PR-head CI and Web / Integration E2E workflows were checked through GitHub and completed successfully. Workflow success is not a claim that every conditional device or integration job ran on every PR.

| Stage         | Merged PR                                                     | Main revision | CI                                                                          | Web / Integration E2E                                                       |
| ------------- | ------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| F01.1 ADR     | [#1128](https://github.com/sauron9521/gym-platform/pull/1128) | a9b6f0a3      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46592647252) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46592647384) |
| F01.2 graph   | [#1129](https://github.com/sauron9521/gym-platform/pull/1129) | 810a0e0f      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46594524969) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46594524919) |
| F01.3 tooling | [#1130](https://github.com/sauron9521/gym-platform/pull/1130) | 69d5b333      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46596195774) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46596195847) |
| F01.4 pilot   | [#1132](https://github.com/sauron9521/gym-platform/pull/1132) | 5a30a5c7      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46598835128) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46598834898) |
| F01.5a        | [#1134](https://github.com/sauron9521/gym-platform/pull/1134) | 4eb8808f      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46604109429) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46604109431) |
| F01.5b/c      | [#1135](https://github.com/sauron9521/gym-platform/pull/1135) | f85a0f70      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46605489070) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46605489080) |
| F01.5d/e      | [#1136](https://github.com/sauron9521/gym-platform/pull/1136) | cec4f377      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46608020237) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46608020153) |
| F01.5f        | [#1137](https://github.com/sauron9521/gym-platform/pull/1137) | 5d17e19c      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46610253464) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46610253553) |
| F01.5g        | [#1138](https://github.com/sauron9521/gym-platform/pull/1138) | 16434e16      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46612113615) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46612113613) |
| F01.5h        | [#1139](https://github.com/sauron9521/gym-platform/pull/1139) | 2b96e348      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46613676048) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46613676013) |
| F01.6         | [#1140](https://github.com/sauron9521/gym-platform/pull/1140) | 66f98c97      | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46615636451) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46615636388) |

The #1140 CI run additionally confirms the actual required tooling job's new client-boundary step, existing workspace step, Quality workspaces, Windows pre-push, Mobile iOS Dev / Windows Metro, browser shards, relevant Docker builds and final Quality / Node 24 succeeded. The [advisory static CI analysis](https://github.com/sauron9521/gym-platform/actions/runs/46615636620) succeeded separately. The connector exposes PR-triggered workflow runs, not independent main push-run evidence. No branch-protection change is asserted.

## Current source and public surface inventory

A read-only tracked JS/TS inventory and TypeScript AST review of static import/export declarations, with registered paths obtained from the actual required client configuration. Counts are not a global semantic naming proof; framework route filenames are excluded from the kebab-case check. Named export counts include aliases and type exports, not unique symbols.

| App     | Tracked JS/TS files | Registered slices | Public entrypoints | Named exports | Explicit type-only exports |
| ------- | ------------------: | ----------------: | -----------------: | ------------: | -------------------------: |
| Athlete |                 201 |                11 |                 33 |            40 |                          0 |
| Trainer |                  42 |                 4 |                  7 |             7 |                          0 |
| Admin   |                  26 |                 2 |                  4 |             6 |                          1 |
| Website |                  57 |                 5 |                  6 |             6 |                          0 |
| Mobile  |                 208 |                17 |                 57 |            84 |                         14 |
| Total   |                 534 |                39 |                107 |           143 |                         15 |

All registered slices have index.ts. No wildcard exports, exported implementation declarations in registered entrypoints, non-kebab-case non-route JS/TS filenames, or static same-slice aliases were found. The registered surfaces are explicit, narrow re-exports; additional runtime-specific entrypoints are intentional. Shared UI and framework indexes are not counted as slice entrypoints.

Fresh required client graph: 538 owned modules and 1,956 outgoing records per combined five-app runtime set (graph includes non-JS/TS modules). Both resolver variants per app reproduce the same counts; all ten profiles report zero errors. Zero unresolved/circular records, unregistered slices, private incoming imports, upward imports or prohibited own-barrel imports under the configured scope. Exact 46 existing peer allowances remain, with no stale allowances. See [F01.6 enforcement evidence](../../audits/client-boundary-enforcement-2026-12-01.md) and the [registry](../../../tooling/config/client-peer-contracts.json). Graph paths are not a full bundler/runtime or side-effect proof.

## Naming and acceptance dispositions

| Scope                                  | Disposition                                                                                                                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FN01–FN03, FN05, FN13, FN15–FN18       | Verified for the registered structural scope; objective file, slice, layer and export-boundary checks and framework conventions preserved.                                                      |
| FN04, FN06–FN11, FN14                  | Risk-based semantic convention review remains ongoing; representative current hooks/query/form and feature-local Zustand ownership observed, not a full identifier-by-identifier certification. |
| FN12 / PA12–PA13                       | Narrow runtime entrypoints and framework build evidence; full transitive server/client side effects, SSR/hydration and device behavior remain separate F02/F09/F10 work.                        |
| IA02–IA07, IA09, IA11–IA15             | Verified scoped public/relative boundaries and resolver parity; NR012 alias retirement and import grouping remain separate risk-based work.                                                     |
| PA01, PA03, PA05–PA11, PA14, PA16–PA18 | Verified registered entrypoints, explicit exports, private-boundary, relative resolution, cycle and staged enforcement evidence. PA10 minimum export semantics remain review-driven.            |
| NA06                                   | Scoped technical acceptance for the delivered boundary migration; semantic naming and alias residuals below remain open.                                                                        |
| NA07–NA08, NA11                        | Tracked contract parity against the NM07 starting revision; not final API/DB or fresh generated-client acceptance.                                                                              |
| NA09–NA10                              | Scoped architecture gates and actual required CI execution verified.                                                                                                                            |
| NA12–NA15                              | Client test/build history, docs and issue reconciliation recorded; full-stack/device acceptance, final exception and roadmap closure remain NM12.                                               |

NR012: Athlete and Website already use layer aliases in tracked production static imports (Athlete: 38 @features, 139 @shared, three @widgets; Website: seven @app, 18 @i18n, eight @widgets, 38 @shared). Their legacy @/* mapping remains in tsconfig, with Athlete focused negative resolver fixtures deliberately exercising it. Trainer, Admin and Mobile use @/* as their sole configured app-local alias (37, 30 and 246 static records respectively). There is no justification for adding duplicate aliases or removing an active mapping without a resolver migration. Preserve the temporary compatibility mapping until a bounded retirement review covers framework, tests, lint and tooling. Retain negative fixtures with explicit synthetic alias configuration; no blanket exception to slice boundaries. #1006/#370/#920 own the review.

Other residuals: F02 SSR/hydration, semantic hook/query/state/form naming, F03–F10 feature-specific standards, bundle measurements, visual/a11y and physical native device acceptance remain independent. The local suite reported pre-existing next-intl timezone fallback diagnostics and Expo dependency sourcemap warnings, not failures. Review timezone/hydration under F02/F09 instead of suppressing the diagnostic. Preserve exact peer allowance review triggers and independent native work #322/#324/#325/#349. Trainer editor migration #365 and shared package audit #370 remain open.

## Fresh verification on reviewed main

Isolated worktree, frozen offline install, Prisma generation, no active database operation.

| Verification                      | Result                          |
| --------------------------------- | ------------------------------- |
| Required client architecture gate | 10/10 profiles, zero errors     |
| Existing workspace import gate    | Pass                            |
| Athlete contract/component        | 239 + 172                       |
| Trainer                           | 203                             |
| Admin contract/component          | 22 + 53                         |
| Website contract/component        | 41 + 43                         |
| Mobile contract/unit              | 171 + 475                       |
| All five client test tasks        | 1,419 passed, zero cached tasks |

The fresh client test run took approximately 45 seconds locally; client and workspace graph commands together approximately 15 seconds. These timings are one local observation, not a CI performance budget. Framework build and integration evidence comes from the verified implementation PRs and #1140 CI; this documentation-only acceptance does not rerun full-stack build, real browser or physical-device E2E.

Tracked diff from NM07 base `2494b33e2db3ff19785418630b46f46938548889` to reviewed main is empty for canonical API OpenAPI, Prisma and generated API-client files. OpenAPI blob `502a97f9b8b29dd357c4158d30615eb7980f2d64`; generated schema blob `e07cb948185e28bd30a9d9e49106c63cf5e5fec0`. The intervening lockfile difference belongs to separate security PR #1131 (cross-spawn 7.0.6 → 7.1.2); do not revert it. No new package added by this boundary migration.

Reproduce on the pinned revision:

```bash
pnpm architecture:cruise:clients
pnpm architecture:cruise:boundaries
pnpm exec turbo run test --concurrency=2 --filter=@ovranto/athlete --filter=@ovranto/trainer --filter=@ovranto/admin --filter=@ovranto/website --filter=@ovranto/mobile
git diff --exit-code 2494b33e2db3ff19785418630b46f46938548889..HEAD -- apps/api/openapi apps/api/prisma packages/api-client/src/generated
```

## Issue reconciliation and handoff

All F01.1–F01.6 implementation checklist items in #1006 have corresponding merged evidence. #1006 remains open pending owner acceptance; this PR does not mutate its checklist or close issues. #380, #354, #393, #370, #920, #711, #349 and #389 were verified open; reuse those owners rather than creating duplicate work. #387 is closed, not evidence of full F06/F07 implementation.

Recommend accepting the scoped NM07 FSD boundary milestone after this documentation PR passes CI and the owner merges. Carry NR012 and risk-based semantic residuals explicitly; a bounded alias retirement review can follow before NM08. NM08 begins with read-only REST/OpenAPI and Prisma logical/physical naming assessment under N06/DN01–DN18. No wire change, Prisma migration, persisted identifier change, production cutover, release or Beta GO is authorized here.
