# ADR-010 — ABI06f4 Workouts migration review

- **Decision:** Technical PASS for Workouts transport migration.
- **Baseline:** [a541b3c](https://github.com/sauron9521/gym-platform/commit/a541b3ca5f12108f1d00aab7c2f19c6fbdc79607), after the route inventory.
- **Reviewed main:** [410b605](https://github.com/sauron9521/gym-platform/commit/410b605100475344651837386b8913737a69eb6d), after #1073.
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), [ADR-010](adr-010-segregated-api-interfaces.md), [Workouts inventory](adr-010-workouts-boundary-inventory.md).

## Merged evidence

| Slice         | PR                                                            | Final head | CI                                                                          | Web Integration E2E                                                         |
| ------------- | ------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| f1 inventory  | [#1071](https://github.com/sauron9521/gym-platform/pull/1071) | `6426a813` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46281604544) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46281604508) |
| f2 contract   | [#1072](https://github.com/sauron9521/gym-platform/pull/1072) | `7cebba58` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46282234516) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46282234644) |
| f3 relocation | [#1073](https://github.com/sauron9521/gym-platform/pull/1073) | `6708b74e` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46283116413) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46283116339) |

The three PRs are in main. The #1073 CI run passed both API PostgreSQL shards, critical API coverage, affected workspace quality and source inventory checks. Landing jobs, dependency vulnerability audit, monitoring shadow and Windows pre-push were skipped.

## Acceptance evidence

- **Ownership and DI:** Athlete API owns all ten routes. The composition suite confirms there is one WorkoutsController registration and one WorkoutsService provider. WorkoutsModule has zero controllers, retains its three module imports and exports only the existing service. The provider, repositories and policy logic are unchanged across the baseline and reviewed main.
- **Contracts:** Full OpenAPI deep equality passed across the pinned revisions. The canonical document contains 95 paths, 117 operations and 117 unique IDs. Client declarations match after member-order normalization. The ten controller methods and class decorators match after excluding the original rate-limit decorators and stable-operation replacements.
- **Behavior:** Transport tests cover method/path pairs, historical keys, inherited budgets and explicit read and set-write overrides. The #1073 Express check confirmed ten routes registered exactly once. HTTP and repository suites cover actor scoping, completed-workout export, idempotency, state transitions and locking, capability revocation, and set throttling.
- **Inventory:** Exact relocations record the controller and both transport specs under their original filenames. The frozen source inventory, Prisma files and dependency lockfile are unchanged.
- **Fresh checks:** 261 targeted tests passed locally. On the pinned main, 124 tests across eight HTTP, rate-limit, composition and repository suites passed on the home Linux PC with disposable PostgreSQL 17. The existing pg concurrent-query deprecation warning was emitted.

## Next: ABI07 composition

Review AppModule feature imports and audience-module ownership before removing redundant composition. Evaluate audience OpenAPI views against the existing canonical contract. Preserve the ABI08 acceptance gate. Core organization remains deferred under [#964](https://github.com/sauron9521/gym-platform/issues/964).
