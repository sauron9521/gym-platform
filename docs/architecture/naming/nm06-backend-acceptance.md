# NM06.8 — Backend internal naming and Public API acceptance

Reviewed main: [f073833f](https://github.com/sauron9521/gym-platform/commit/f073833f4cb70c37fcc6749158e1efbc64a1f788), 2026-11-30. This is a scoped N04/N09/N10 review, not a complete semantic or release certification. NR011 and the planned barrel retirement are accepted on the reviewed main. Internal semantic naming remains risk-based; the remaining actionable work below is not marked complete.

See the [NM06 follow-up review](nm06-follow-up-review.md) for the merged residual slices and the NM07 handoff.

## Delivered slices

All seven PRs are merged; both exact-head workflows were verified completed successfully through GitHub.

| Stage                                    | PR                                                            | Main revision | CI                                                                          | Web / Integration E2E                                                       |
| ---------------------------------------- | ------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| NM06.1 — explicit Authentication exports | [#1113](https://github.com/sauron9521/gym-platform/pull/1113) | 201559b9      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46511717157) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46511717163) |
| NM06.2 — retire five barrels             | [#1114](https://github.com/sauron9521/gym-platform/pull/1114) | 2434d939      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46513739074) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46513739153) |
| NM06.3 — database entrypoint             | [#1115](https://github.com/sauron9521/gym-platform/pull/1115) | 7722cf6e      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46515125040) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46515124980) |
| NM06.4 — infrastructure aliases          | [#1116](https://github.com/sauron9521/gym-platform/pull/1116) | 88c14c9f      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46516472530) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46516472290) |
| NM06.5 — common aliases                  | [#1117](https://github.com/sauron9521/gym-platform/pull/1117) | 363411bc      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46517753507) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46517753597) |
| NM06.6 — Core aliases                    | [#1118](https://github.com/sauron9521/gym-platform/pull/1118) | 9e5445e6      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46518891944) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46518891829) |
| NM06.7 — legacy alias retirement         | [#1120](https://github.com/sauron9521/gym-platform/pull/1120) | f073833f      | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46520423808) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46520423854) |

## Source inventory and boundary evidence

Read-only inventory from tracked API src/test/prisma/scripts JavaScript/TypeScript files (extensions ts, mts, cts, js, mjs, cjs); 696 files, including 584 under src. Production-source classification excludes src/test segments and spec/test TS suffixes, leaving 356 files. The existing parseModuleImports and sourceAliasPath functions read 3,884 literal module specifiers; string fixtures/comments are not counted as imports. For tracked local targets, resolve explicit relative ESM or canonical aliases to the exact path, .ts equivalent, extensionless .ts, or index.ts. This supplemental inventory is not a new gate or exhaustive compiler resolver.

| Evidence                                                                                         | Count |
| ------------------------------------------------------------------------------------------------ | ----: |
| Non-kebab-case production TS filenames (dot suffixes allowed)                                    |     0 |
| Literal retired source aliases                                                                   |     0 |
| Core public-api.ts                                                                               |    11 |
| Other source index.ts                                                                            |     1 |
| Wildcard exports in those 12 entrypoints                                                         |     0 |
| Named Core exports (including aliases, not unique across features)                               |   174 |
| Explicit type-only Core named exports                                                            |    66 |
| Production Core-to-Core private imports (tracked resolved targets, excluding module composition) |     0 |
| Production own-public-API imports                                                                |     0 |
| Test own-public-API imports                                                                      |    18 |
| Source-test cross-Core private imports (includes infra contract tests)                           |     7 |

| Core feature                  | Named exports | Type-only | Tracked incoming import records |
| ----------------------------- | ------------: | --------: | ------------------------------: |
| account-deletion-requests     |             3 |         1 |                               6 |
| accounts                      |            23 |        11 |                              42 |
| authentication                |            21 |         7 |                              30 |
| body-measurements             |            11 |         4 |                               5 |
| exercises                     |            16 |         6 |                              19 |
| notifications                 |            14 |         4 |                              21 |
| trainer-athlete-relationships |            12 |         4 |                              13 |
| trainer-onboarding            |             9 |         4 |                               7 |
| training-programs             |            38 |        16 |                              19 |
| workout-analytics             |            10 |         2 |                               5 |
| workouts                      |            17 |         7 |                               9 |

The one infrastructure exception, src/infra/database/index.ts, has two named exports and 124 incoming records in the tracked inventory; retain the scoped provider/module entrypoint. No generated implementation is exported by it. The explicit WorkoutAnalytics type re-export from Workouts is a cross-feature public contract, not an own barrel. Test edges are not production leaks; seven private-select test imports in the OpenAPI response contract suite support schema parity. Preserve those tests. The 18 own-public-API test edges include boundary/identity tests and ordinary tests; distinguish them in the follow-up below.

## N04 semantic review and remaining work

Filename suffix inventory (not violation counts): 44 service, 28 repository, four store, five provider, five facade, one use-case, 21 policy, seven guard, 11 schema/schemas, 34 DTO and two responses files. Representative review: Prisma session/token/MFA stores manage technical authentication state; repository classes persist domain data; UsersAuthFacade and Avatar facades narrow responsibilities; PublishProgramUseCase delegates persistence through PublishProgramPort; publication.provider.ts composes the implementation. Zod schema plus inferred DTO exports (for example update-my-preferences.dto.ts) are valid transport pairs, not grounds for splitting every file. Existing domain input/command/result types remain appropriate; do not mandate CQRS. TrainingProgramsService delegates to six specialized services, and a broad orchestration name is not itself a defect.

| ID      | Finding / decision                                                                                                                                                                                                                        | Risk, owner and next action                                                                                                                                                                                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NM06-R1 | Three Authentication constructor fields named usersRepository actually inject UsersAuthFacade: jwt-auth.provider.ts, session-auth.provider.ts, credentials.service.ts.                                                                    | Low; CN01/CN08; #919/#920. Next NM06.9: rename only the private fields to usersAuthFacade, preserve injected class, behavior and all contracts; focused auth tests.                                                     |
| NM06-R2 | Ordinary Authentication guard/service tests import their own public-api.ts (account-recovery-rate-limit.guard.spec.ts, verification-resend-rate-limit.guard.spec.ts, admin-session.facade.spec.ts, admin-sign-in.service.spec.ts).        | Low; PA08/PA09; #920. Separate small slice to use direct internal imports; retain tests intentionally asserting public exports/identity. Review remaining own-barrel test edges rather than deleting contract coverage. |
| NM06-R3 | Accounts findMyCapabilities, findMyCapabilitiesForWrite, findMe and findMyWorkoutPreferences throw for absent records, while find convention implies optional results.                                                                    | Medium; CN06; #919. Audit all consumers and required/optional semantics, including AccountCapabilitiesReader, before a separate rename; never alter exceptions merely to match names.                                   |
| NM06-R4 | TrainerAthletesService and UsersService/UsersRepository naming is historical; User and Profile remain domain concepts. Workouts still injects broad ExercisesService and TrainerAthletesService; relationships still inject UsersService. | Medium; CN01/CN07/PA10; #919. Narrow real consumer contracts before deciding class/file rename; no blanket plural replacement, new facades, or changes to HTTP/Prisma terms.                                            |
| NM06-R5 | ADR-007 has eight files with 11 exact inward import allowances (Prisma types, Zod, shared domain helpers and two common RBAC helpers).                                                                                                    | Medium; CN12/PA11; #563/#920. Preserve exact non-growing allowances; separate projection/authorization/schema boundaries when justified.                                                                                |
| NM06-R6 | 67 alias misclassifications and 10 known test edges remain in resolver shadow. Existing guard covers feature/module/provider and opted-in inner file cycles, not a proof of all-file acyclicity or all export side effects.               | Medium; PA13/PA14/PA17; #918/#920. Keep shadow and ratchet; assess parity before enforcement. No suppression or second universal naming engine.                                                                         |
| NM06-R7 | Mail contains templates loaded by AppModule; no TS files under src/mail.                                                                                                                                                                  | Deferred; N09; #354/#920. No #mail alias without code ownership need. Preserve asset paths and runtime behavior.                                                                                                        |
| NM06-R8 | Import ordering, semantic identifier case, every predicate/verb, minimum necessary exports and all indirect side effects have not been exhaustively audited.                                                                              | Risk-based; CN04–06/IA10/PA10/PA13; #918/#919/#920. Review objective candidates with existing tools; no wholesale aesthetic rewrite or unsupported compliance claim.                                                    |

The architecture decision about the final Core composition/aggregate CoreModule remains reserved for separate owner review; this audit neither creates it nor makes a final decision. External API/DB identifiers remain NM08 and separate GO. Backend-only review does not accept frontend/mobile PA03, PA12 or workspace-wide boundaries.

## Local verification and contract preservation

Isolated worktree from the reviewed main; frozen offline dependency install and Prisma generation. No active database operations. Cumulative tracked diff from the parent of NM06.1 to reviewed main is empty for canonical OpenAPI, generated client, Prisma files and pnpm lockfile. OpenAPI blob 502a97f9b8b29dd357c4158d30615eb7980f2d64; client blob e07cb948185e28bd30a9d9e49106c63cf5e5fec0.

| Verification                           | Fresh result                                                                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| architecture:check / architecture:deps | PASS                                                                                                                                                          |
| test:architecture                      | 128/128                                                                                                                                                       |
| test:contracts                         | 12/12                                                                                                                                                         |
| Readiness and resolver-shadow tooling  | 14/14                                                                                                                                                         |
| Prisma generate / typecheck:e2e        | PASS                                                                                                                                                          |
| Resolver shadow                        | 627 modules, 2,597 records, 71 Core alias records; zero unresolved, missing original specifier pairs, source-set differences, retained or relative violations |
| Shadow raw diagnostics                 | 77 unchanged; 67 alias misclassifications and 10 known test edges                                                                                             |

NM06.7 separately passed full API unit 2,093/2,093, selected runtime E2E 99/99, native compiled ESM rejection and fresh contract generation. Required CI passed for every implementation slice. This documentation-only review does not rerun the entire runtime suite or regenerate the contract independently.

Reproduce the tracked baseline and existing checks:

```bash
git diff --exit-code 201559b99b2302c8171caefb3f3b670d94b5a1d5^..HEAD -- apps/api/openapi/openapi.json packages/api-client/src/generated/schema.d.ts apps/api/prisma pnpm-lock.yaml
git ls-files apps/api/src | grep -E '/(index|public-api)\.ts$'
git grep -n -F '#src/' -- apps/api/src apps/api/test apps/api/prisma
pnpm --filter @ovranto/api db:generate
pnpm --filter @ovranto/api typecheck:e2e
pnpm --filter @ovranto/api architecture:check
pnpm --filter @ovranto/api architecture:deps
pnpm --filter @ovranto/api test:architecture
pnpm --filter @ovranto/api test:contracts
pnpm test:tooling scripts/api-migration-readiness.test.mjs scripts/dependency-cruiser-api-shadow.test.mjs
node scripts/dependency-cruiser-api-shadow.mjs
```

The grep command is expected to exit 1 (no matches). Use the pinned revision for reproduction, not a later moving main.

## Acceptance and handoff

- NR011: accepted on reviewed main, 249/249 retired; PA02/05/07/16 and scoped alias/barrel checks verified, database entrypoint exception retained. NA09/NA10 verified for this scope.
- NA05: partial, with concrete R1–R8 findings; NA13: current documentation reconciled by this PR, pending owner merge. NA07/NA08/NA11 tracked parity and slice CI evidence, not final NM12 acceptance.
- Next NM06.9 (R1), then bounded R2 and R3 review; carry R4–R8 through existing architecture work based on risk, not a naming quota. Proceed to NM07 only after reconciling these dispositions; no mandatory global rewrite.
- Existing #354, #380, #563, #918, #919, #920 and #1006 are verified open. Reuse M05 ownership for SA01–03 and #1006 for client boundaries. No issue closures or duplicate milestones. No production/Beta/release GO.

This acceptance record itself requires normal CI and owner merge.
