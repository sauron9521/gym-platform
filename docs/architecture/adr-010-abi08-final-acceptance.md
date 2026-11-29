# ADR-010 — ABI08 final technical acceptance

- **Reviewed baseline:** [main f0f23a8c](https://github.com/sauron9521/gym-platform/commit/f0f23a8c27c6bafec720a31c324aa55cddac55b9), after [#1082](https://github.com/sauron9521/gym-platform/pull/1082).
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), E14 [#354](https://github.com/sauron9521/gym-platform/issues/354), [ADR-010](adr-010-segregated-api-interfaces.md).
- **Disposition:** technical acceptance recommended for the agreed transport/composition scope, subject to the acceptance PR's required checks and manual owner merge. Not a release approval or Core organization decision.

## Delivery reconciliation

| Stage    | Merged evidence                                                                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ABI01–03 | [#910](https://github.com/sauron9521/gym-platform/pull/910), [#912](https://github.com/sauron9521/gym-platform/pull/912), #913–916 and #926: ADR, inventory, composition and source guardrails. |
| ABI04    | [Users pilot review](adr-010-users-pilot-review.md), #929: Users/Admin separation.                                                                                                              |
| ABI05    | [Auth review](adr-010-auth-migration-review.md), #940: Public/Shared/Admin Auth and session/provider parity.                                                                                    |
| ABI06a   | [Trainer Onboarding review](adr-010-trainer-onboarding-migration-review.md).                                                                                                                    |
| ABI06b   | [Notifications, Account Deletion, Body Measurements, Workout Analytics](adr-010-abi06b-migration-review.md), #955.                                                                              |
| ABI06c   | [Trainer–Athletes review](adr-010-abi06c-migration-review.md), #962; [#964](https://github.com/sauron9521/gym-platform/pull/964) defers Core organization.                                      |
| ABI06d   | [Exercises review](adr-010-abi06d-migration-review.md), #1058.                                                                                                                                  |
| ABI06e   | [Training Programs review](adr-010-abi06e-migration-review.md), #1070.                                                                                                                          |
| ABI06f   | [Workouts review](adr-010-abi06f-migration-review.md), #1074.                                                                                                                                   |
| ABI07a   | [Composition inventory](adr-010-abi07a-composition-inventory.md), #1076.                                                                                                                        |
| ABI07b   | #1077–1081: eleven redundant business-module imports removed with real AppModule-only tests.                                                                                                    |
| ABI07c   | [Audience OpenAPI evaluation](adr-010-abi07c-audience-openapi-evaluation.md), #1082; derived views feasible, separate implementation under OC08.                                                |
| ABI08    | This record and the exhaustive Express route-registration regression. Acceptance PR and owner merge pending.                                                                                    |

Earlier stage reviews are historical evidence, not claims that their original route counts describe current main. ABI05 had 107 operations; subsequent product work added operations. Compatibility is evaluated against each migration's pinned baseline, not by freezing all product development to the ABI01 snapshot.

## Final topology and contracts

One NestJS/Express application, one AppModule, one PostgreSQL/Prisma model; five audience roots import 22 leaf API modules. All eleven business modules declare `controllers: []` and have audience manifests; no legacy feature controller files remain. No direct business module import remains at AppModule. Root configuration, authentication library, mail, database, scheduling, metrics, audit, health, throttling, guards/filter and middleware remain.

| Audience             |          Leaf modules | Controllers | OpenAPI operations |
| -------------------- | --------------------: | ----------: | -----------------: |
| Public               |                     3 |           7 |                 14 |
| Shared               |                     8 |          10 |                 37 |
| Athlete              |                     5 |           5 |                 24 |
| Trainer              |                     2 |           7 |                 25 |
| Admin                |                     4 |           5 |                 15 |
| Product total        |                    22 |          34 |                115 |
| Health / operational | Separate HealthModule |           1 |                  2 |

The canonical OpenAPI contains 95 paths, 117 distinct operations and 117 unique operation IDs; the excluded internal metrics controller adds one registered GET operation. ABI07c established a disjoint partition by HTTP method/path. The new permanent AppModule-only test compares **arrays** of actual Express controller registrations against the canonical contract plus the excluded metrics route; duplicated registrations cannot be hidden by Swagger path merging. The three existing all-method middleware registrations on `/{*splat}` are counted separately. Adapter migration must re-evaluate this Express-specific test rather than silently skip it.

Compared `3bfaeed0` (ABI07a baseline after ABI06 acceptance) with `f0f23a8c` across API runtime source, Prisma, canonical OpenAPI, api-client and lockfile: only 22 deleted lines in AppModule (the eleven redundant imports and eleven module-array entries). No runtime business, security, contract, schema or dependency change in ABI07. Canonical regeneration on the acceptance branch produced no diff in either tracked artifact; OpenAPI blob `9d216f9cd9fb06fcdcf35e9aca0e119fe40bccd3`, generated client blob `e07cb948185e28bd30a9d9e49106c63cf5e5fec0`.

## Acceptance criteria and scope

| Issue #909 criterion                                                                    | Evidence and disposition                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes, HTTP/OpenAPI, errors, sessions and generated client                             | Per-slice reviews above; unchanged ABI07 runtime apart from root edges; complete canonical deep equality, drift check, response contract tests and actual route multiplicity. Technical PASS.                                                                                                                                       |
| Inward domain ownership and no duplicate/shared controller or direct persistence bypass | Eleven controller-free modules, 34 audience controllers, source manifest/registration checks, dependency boundary checks and runtime composition. Existing pragmatic feature contracts retained; this is not an all-module Clean Architecture rewrite. Technical PASS for ADR-010.                                                  |
| Administrative and ordinary security                                                    | Existing ordered authentication registry and real stores, separate privileged sessions, MFA, permissions, audit, origin/CSRF and throttling. Existing negative tests, #1081's Auth/Users run and fresh infrastructure regression; no policy changes. Technical PASS for migration parity, not comprehensive security certification. |
| Guardrails and test evidence                                                            | Existing architecture, dependency-cruiser, CI and E2E gates retained; no weakened checks or skipped acceptance assertions. Final PR required CI remains pending at review.                                                                                                                                                          |
| Future extraction criteria                                                              | ADR-010's measured scaling/release/isolation criteria and separate owner GO remain authoritative. No deployment split, worker extraction or Core layout authorized.                                                                                                                                                                 |

The scoped source guardrails disallow inward imports of API interfaces, cross-audience imports, private feature/persistence imports by adapters and invalid controller ownership. ADR-007 inner-layer enforcement remains opt-in for Training Programs, Workouts and Trainer–Athletes; broader cross-feature public contracts and additional inner-layer migration are explicitly tracked under SA02/SA03. Static analysis does not prove all possible indirect data flows or authorization correctness; negative HTTP, real database and contract tests remain necessary.

## Evidence from composition delivery

| PR                                                            | Merged main | Prior PR CI                                                                 | Prior Web Integration E2E                                                   |
| ------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [#1077](https://github.com/sauron9521/gym-platform/pull/1077) | `282e9f60`  | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46286328289) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46286328085) |
| [#1078](https://github.com/sauron9521/gym-platform/pull/1078) | `d9085daf`  | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46286869313) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46286869320) |
| [#1079](https://github.com/sauron9521/gym-platform/pull/1079) | `25ce01f9`  | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46287549684) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46287549675) |
| [#1080](https://github.com/sauron9521/gym-platform/pull/1080) | `dc3d8da4`  | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46288781842) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46288781794) |
| [#1081](https://github.com/sauron9521/gym-platform/pull/1081) | `8e93544a`  | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46289456468) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46289456426) |
| [#1082](https://github.com/sauron9521/gym-platform/pull/1082) | `f0f23a8c`  | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46290509747) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46290508877) |

Fresh local checks on the acceptance branch (isolated worktree, frozen dependencies, PostgreSQL 17, Redis 7, 24 migrations and standard seed):

- Full API unit run: 2090/2090 tests across 227 suites. Documentation lint and 3/3 documentation tests passed.
- API architecture checks and all 114 architecture tooling tests; dependency-cruiser workspace named/relative boundary check; both API TypeScript checks and lint passed.
- Production composition 73/73, including five cron schedules, worker cleanup, singleton providers/stores, full OpenAPI equality and exact Express controller registration. Initial new route assertion also counted Nest wildcard middleware; explicitly separated its three registrations and reran successfully.
- Nine infrastructure/security regression suites, 47/47: AppModule probes, OpenAPI responses, health, private metrics, CSRF trusted origins, workout-set throttling, Redis distributed quotas/observability and proxy handling.
- Canonical drift check, shared api-client typecheck and 31/31 api-client tests passed. No restricted-profile client or runtime audience Swagger endpoint introduced.

These runs are targeted fresh evidence plus the existing merged per-slice CI and regression evidence. They do not substitute for the final PR required CI or for native device, multi-replica deployment, production security or Beta acceptance. The pg driver deprecation warning from earlier integration evidence remains separate from this migration.

## Follow-up and closure rule

- After the acceptance PR merges with required checks, reconcile ABI06–08 in #909 and close the agreed migration scope only after checking the merged commit. This document does not auto-close the issue.
- Next discuss the final business-core organization under #964: retain `modules/`, introduce a composition CoreModule, rename/reorganize the directory, or extract a package. None is approved; compare actual dependency graph, coupling, DI and ownership, migration and extraction cost before selecting an option.
- Keep SA01–07 [#918](https://github.com/sauron9521/gym-platform/issues/918), [#919](https://github.com/sauron9521/gym-platform/issues/919), [#920](https://github.com/sauron9521/gym-platform/issues/920), [#921](https://github.com/sauron9521/gym-platform/issues/921), [#922](https://github.com/sauron9521/gym-platform/issues/922), [#923](https://github.com/sauron9521/gym-platform/issues/923), [#924](https://github.com/sauron9521/gym-platform/issues/924) independent; recheck current ownership and issue status before implementation.
- OC08 derived audience docs, OpenAPI completeness, LF02 oasdiff, API03 versioning, storage/worker isolation, infrastructure, security and QA acceptance remain their own approved strategies and gates. Do not reopen transport migration merely to rename folders or duplicate a shared route.

Future Admin extraction requires measured independent scaling, release coupling or explicit isolation need, then an owner-approved design covering identity and authorization, credentials, network, migrations, data/transaction and job ownership, observability, compatibility, deployment and rollback. Endpoint count or completed folder segregation alone is not sufficient.
