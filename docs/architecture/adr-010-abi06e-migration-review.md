# ADR-010 — ABI06e6 Training Programs migration review

- **Decision:** Technical PASS for the Training Programs transport migration.
- **Baseline:** [53f693f](https://github.com/sauron9521/gym-platform/commit/53f693f30eaebee8ec915c04d2a8756de0112f4e).
- **Reviewed main:** [ee91bd8](https://github.com/sauron9521/gym-platform/commit/ee91bd892b0e18691edeb180ec472bf28054b6cb), after #1069.
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), [ADR-010](adr-010-segregated-api-interfaces.md), [ABI06e1 inventory](adr-010-training-programs-boundary-inventory.md).

## Merged evidence

All ten implementation PRs are in main. Both workflows succeeded on each final PR head.

| Slice          | PR                                                            | PR head    | CI                                                                          | Web Integration E2E                                                         |
| -------------- | ------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| e1             | [#1059](https://github.com/sauron9521/gym-platform/pull/1059) | `ecdd742e` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46253096333) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46253096209) |
| e2             | [#1061](https://github.com/sauron9521/gym-platform/pull/1061) | `be8065aa` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46269948894) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46269948902) |
| e3 Shared      | [#1062](https://github.com/sauron9521/gym-platform/pull/1062) | `4259ccb7` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46270842889) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46270842893) |
| e3 Athlete     | [#1063](https://github.com/sauron9521/gym-platform/pull/1063) | `8ae0d26d` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46272979945) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46272980075) |
| e4 assignments | [#1064](https://github.com/sauron9521/gym-platform/pull/1064) | `b6f4e87c` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46273828312) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46273828295) |
| e4 programs    | [#1065](https://github.com/sauron9521/gym-platform/pull/1065) | `94b59957` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46274473001) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46274473015) |
| e5 versions    | [#1066](https://github.com/sauron9521/gym-platform/pull/1066) | `2fdde1c3` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46276596080) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46276596124) |
| e5 workouts    | [#1067](https://github.com/sauron9521/gym-platform/pull/1067) | `b20b6551` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46277776371) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46277776386) |
| e5 exercises   | [#1068](https://github.com/sauron9521/gym-platform/pull/1068) | `4e227eb3` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46279734973) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46279734931) |
| e5 sets        | [#1069](https://github.com/sauron9521/gym-platform/pull/1069) | `d132d174` | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46280593626) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46280593581) |

Final #1069 CI passed both PostgreSQL API shards, API coverage and aggregate, affected-workspace quality, and source inventory. All four PostgreSQL Web integration shards and their aggregate passed. Landing jobs, dependency vulnerability audit, monitoring shadow and Windows pre-push were skipped.

## Acceptance evidence

- **Ownership:** Trainer owns 23 operations, Shared owns the two assignment reads, and Athlete owns assignment completion. The business module has zero controllers and exports only TrainingProgramsService. Nest composition confirms a single service provider and exclusive registration of each migrated controller.
- **HTTP compatibility:** The full OpenAPI documents are deeply equal across the baseline and reviewed main. There are 95 paths, 117 operations and 117 unique operation IDs. Generated client declarations match after member-order normalization. Fresh regeneration on the reviewed main produces no tracked diff.
- **Handler compatibility:** All 26 method ASTs and class-level HTTP and authentication decorators match the baseline after excluding the original rate-limit decorators and their stable-operation replacements. Transport specs cover the historical throttler keys and budgets. The two changes outside the adapter and test layers redirect UsersService references through its public contract. Prisma files, the lockfile and the frozen migration inventory match the baseline.
- **Routing:** A Nest/Express bootstrap on the reviewed revision confirmed 26 unique Training Programs routes. The literal assignments list precedes the parameterized program GET, and both exercise and set reorder routes precede their respective parameterized PATCH routes.
- **Persistence and privacy:** A fresh run on disposable PostgreSQL 17 passed 134 tests across eight suites. The run covered app composition, OpenAPI contracts, workouts, published versions, assignment repository and state, version repository, and publication integrity. It exercised assignment transitions, relationship termination races, privacy after revocation and published-version invariants. The existing pg concurrent-query deprecation warning was emitted during the run.

## Next: ABI06f Workouts

Prepare the Workouts boundary inventory and verify consumers, authorization, rate limits and route precedence before moving the first controller. The final Core organization decision remains deferred until the migration stages finish, as tracked in [#964](https://github.com/sauron9521/gym-platform/issues/964). Production and cutover gates are tracked separately.
