# ADR-010 — ABI06d Exercises migration review

- **Decision:** technical PASS for the reviewed Exercises transport migration; recommend ABI06e1 preparation. No production authorization or new security-policy approval.
- **Baseline:** [814bfdc](https://github.com/sauron9521/gym-platform/commit/814bfdc14bc74799e1b65b5734ef08bf1a9a6041).
- **Reviewed main:** [f8e74b89](https://github.com/sauron9521/gym-platform/commit/f8e74b8918e8d66120daa06433098109e2d9be69), after #1057.
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), [ADR-010](adr-010-segregated-api-interfaces.md), [ABI06c review](adr-010-abi06c-migration-review.md), [Exercises inventory](adr-010-exercises-boundary-inventory.md).

## Merged evidence

All five implementation PRs are merged. CI and Web Integration E2E succeeded on the final PR heads.

| Slice | PR                                                            | Merge    | CI                                                                          | Web integration                                                             |
| ----- | ------------------------------------------------------------- | -------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| d1    | [#998](https://github.com/sauron9521/gym-platform/pull/998)   | 4387efac | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46045658731) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46045658701) |
| d2    | [#1054](https://github.com/sauron9521/gym-platform/pull/1054) | da15d4c1 | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46237040557) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46237040563) |
| d3    | [#1055](https://github.com/sauron9521/gym-platform/pull/1055) | 72c8c8f1 | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46240511508) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46240511566) |
| d4    | [#1056](https://github.com/sauron9521/gym-platform/pull/1056) | 8c5fbe39 | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46241911572) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46241911571) |
| d5    | [#1057](https://github.com/sauron9521/gym-platform/pull/1057) | f8e74b89 | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46244098611) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46244098618) |

Final #1057 CI passed both PostgreSQL shards and aggregate, coverage, Admin cookie/proxy browser E2E, both Web fixture browser shards, API/Admin/Athlete/Trainer Docker, signed staging offline contracts, inventory and cutover NO-GO, release NO-GO, operations, observability, quality, tooling and Windows Metro. Dependency vulnerability audit, monitoring shadow, Landing Docker/browser and Windows pre-push were skipped. This review does not treat skipped jobs as executed.

## Acceptance evidence

- **Canonical contract:** full OpenAPI JSON deep equality between the pinned commits: 95 paths, 117 operations and 117 unique operation IDs. Generated TypeScript declarations and interface members are semantically identical after AST normalization and sorting. Fresh contract regeneration produces no tracked diff.
- **Controller parity:** all ten original methods have identical printed TypeScript ASTs after excluding the deliberately replaced rate-limit decorators and added stable-operation decorators. Controller names and class composition differ as intended; authentication metadata and route ordering are preserved. Original operation IDs and default throttler keys remain stable.
- **Ownership:** four optional-authenticated GET operations are Public; three create/update/archive operations are Shared; three trainer-access operations are Athlete. The [inventory](adr-010-exercises-boundary-inventory.md#routes-and-audience-ownership) records the ten exact paths, IDs, statuses and budgets. Public reads remain actor-aware rather than anonymous-only. Shared mutations retain their existing authorization and persisted capability rules.
- **Dependencies:** ExercisesModule has no HTTP controllers. Both application services retain their identities and providers; repositories stay private. Public reads explicitly import TrainerAthletesModule for context. The ExercisesService, WorkoutsService and TrainingProgramExerciseService changes to dependency references are public-contract imports; WorkoutActor uses the same re-exported ExerciseActor type. Real Nest composition tests verify provider ownership and DI.
- **Persistence and authorization:** Prisma, exercise repositories, policies, DTOs, types, selectors, trainer-access service, common authentication, Auth, Users, TrainerAthletes, frozen source inventory and dependency lockfile are unchanged. Preserve live capability checks, active-relationship rechecks, owner and grant visibility, stale-grant rejection, archive history and training-program exercise eligibility.
- **Historical relocation:** four exact new entries map the two original controller files and their adapter specs. The preceding entries and frozen inventory are unchanged; the original controller registry remains in the business module.
- **Architecture progress:** 79/117 operations are audience-owned, up from 69/117 at the baseline. Remaining 38 operations: Training Programs (26), Workouts (10), operational Health (2). Counts are transport-migration evidence, not release-readiness metrics.

## Fresh validation

The pinned main passed 201 tests across 14 seeded PostgreSQL HTTP/integration suites with isolated Redis:

| Suite                                      |  Passed |
| ------------------------------------------ | ------: |
| Workouts HTTP                              |      57 |
| Trainer–Athletes HTTP                      |      37 |
| Workouts repository                        |      33 |
| Training program assignment repository     |      10 |
| Application composition                    |      14 |
| Trainer–Athletes exercise-copy/termination |       3 |
| Exercises HTTP                             |      21 |
| OpenAPI contracts                          |       7 |
| Exercise trainer access                    |       6 |
| Published training program versions        |       6 |
| Exercise program eligibility               |       1 |
| Exercise management revocation             |       2 |
| Exercise creation revocation               |       1 |
| Rate-limit proxy                           |       3 |
| **Total**                                  | **201** |

The test seed contained 18 muscle groups, 28 equipment items and 77 exercises. The suites exercised stale grants, owner isolation, concurrent relationship termination and copying, revocation during writes, exercise archive/history behavior and program eligibility. Architecture and dependency checks, 114 architecture tests, 12 migration/Docker contract tests, 11 coverage-tooling tests, API lint, API and E2E typechecks and canonical contract regeneration passed. The disposable PostgreSQL and Redis containers were scoped to the review. The existing pg concurrent-query deprecation warning remains a future compatibility concern.

Historical #1057 local evidence includes 2,076 API unit tests, 45 targeted E2E tests, 408 Web, 75 Admin, 203 Trainer, 639 Mobile and 531 tooling tests. Mobile initially had a timeout; the full rerun passed without timeout/code changes. This documentation review did not repeat the complete unit, browser or frontend production build suites; the merged workflow evidence is separate.

## Next: ABI06e Training Programs

TrainingProgramsModule currently registers six controllers and 26 operations: programs (4), versions (6), workouts (3), exercises (4), sets (4), assignments (5). It imports Exercises, TrainerAthletes and Users and exports TrainingProgramsService. The literal assignments routes are registered before the parameterized program route. All six controllers currently require authentication.

Proposed sequence, subject to ABI06e1 evidence:

1. **ABI06e1:** inventory all 26 methods, exact operation IDs/statuses/budgets, callers and actual authorization policies. Inspect service contracts, exported providers, dependency graph, and historical relocation entries. Establish baseline and regression coverage, including route precedence.
2. **Contract and identity preparation:** introduce only the required public application contracts; stabilize identities before any controller split or class rename. Keep route ordering and existing authentication/authorization.
3. **Small transport slices:** move independently verified trainer-owned controller groups first. Separate assignment operations by proven audience and preserve single ownership; do not infer authorization from path names. Preserve draft/publication/version and transactional assignment invariants. Exact slice boundaries follow the inventory.
4. **Cumulative review:** canonical parity, real composition, privacy, concurrency, immutable published versions, assignment transitions, linked workout history and full affected-workspace CI.

ABI06f (Workouts), ABI07 composition and ABI08 acceptance remain pending. As directed in [#964](https://github.com/sauron9521/gym-platform/issues/964), final Core organization is deferred until all migration stages finish; no aggregate CoreModule, new package, new service deployment or schema changes are approved here. This is transport acceptance only, not closure of security work or production GO.

[ABI06e1 boundary inventory](adr-010-training-programs-boundary-inventory.md) records the prepared contract and proposed migration slices.
