# NM06-R3 — Accounts lookup semantics

Reviewed [main `3007c6e8`](https://github.com/sauron9521/gym-platform/commit/3007c6e8bf16274a5a7c95ab35706283a8cfec2f) on 2026-12-01. This is the CN06 consumer audit from [NM06.8](nm06-backend-acceptance.md), tracked under [#919](https://github.com/sauron9521/gym-platform/issues/919). The naming convention uses `find` for optional reads and `get` for required reads. The proposed method names below are for subsequent pull requests.

## Required service reads and optional persistence reads

All four methods in [UsersService](../../../apps/api/src/core/accounts/services/users.service.ts) throw `NotFoundException('User not found')` when the corresponding [repository](../../../apps/api/src/core/accounts/repositories/users.repository.ts) read returns `null`. Those reads require an active, non-deleted user. A missing related profile can still produce a valid account response with `profile: null`. The capability policy also accepts a missing trainer profile and derives the grants from the persisted snapshot.

| Required service method      | Optional repository read         | Proposed service method          | Production service call sites |
| ---------------------------- | -------------------------------- | -------------------------------- | ----------------------------: |
| `findMyCapabilities`         | `findCapabilitySnapshot`         | `getAccountCapabilities`         |                            21 |
| `findMyCapabilitiesForWrite` | `findCapabilitySnapshotForWrite` | `getAccountCapabilitiesForWrite` |                             5 |
| `findMe`                     | `findMe`                         | `getMyAccount`                   |                             1 |
| `findMyWorkoutPreferences`   | `findMyWorkoutPreferences`       | `getMyWorkoutPreferences`        |                             1 |

The capability methods also read target accounts, including invitation recipients and relationship participants. The proposed names describe both caller and target lookups. The separate `hasTrainerCapability` predicate returns `false` when the snapshot is missing. The `assertTrainerCapabilityForWrite` guard throws `ForbiddenException` when the snapshot is missing or trainer capability is absent.

## Consumer inventory

Counts cover literal production call sites in eight tracked API TypeScript files at the reviewed SHA. Calls from UsersService to the two identically named repository methods are excluded. Test doubles, integration setup, DI bindings, and documentation references are tracked separately below.

| Consumer                                                                                                                          | Required reads | Transactional reads | Behavior to preserve                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------: | ------------------: | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [ExercisesService](../../../apps/api/src/core/exercises/services/exercises.service.ts)                                            |              1 |                   2 | Create preflight, create write recheck, and the shared management recheck for update and archive.                                            |
| [TrainerAthletesService](../../../apps/api/src/core/trainer-athlete-relationships/services/trainer-athletes.service.ts)           |              6 |                   0 | Invitation actor and target, exercise access context, current participant, and the two conditional acceptance lookups.                       |
| [TrainerDashboardService](../../../apps/api/src/core/trainer-athlete-relationships/services/trainer-dashboard.service.ts)         |              2 |                   0 | Current approval for overview and client progress.                                                                                           |
| [TrainingProgramAccessService](../../../apps/api/src/core/training-programs/services/training-program-access.service.ts)          |              1 |                   0 | Assignment participant access.                                                                                                               |
| [WorkoutAnalyticsService](../../../apps/api/src/core/workout-analytics/services/workout-analytics.service.ts)                     |              4 |                   0 | Athlete checks for summary, personal records, previous sets, and exercise analytics.                                                         |
| [WorkoutsService](../../../apps/api/src/core/workouts/services/workouts.service.ts)                                               |              5 |                   3 | Create, create from program, list, detail, and export checks. Write rechecks for create, set update, and the shared lifecycle update helper. |
| [UsersController](../../../apps/api/src/interfaces/shared/accounts/controllers/users.controller.ts)                               |              3 |                   0 | One call each for current capabilities, account details, and workout preferences.                                                            |
| [NotificationInboxController](../../../apps/api/src/interfaces/shared/notifications/controllers/notification-inbox.controller.ts) |              1 |                   0 | Current capability check for the optional trainer audience.                                                                                  |
| **Total**                                                                                                                         |         **23** |               **5** | **28 calls**                                                                                                                                 |

[AccountCapabilitiesReader](../../../apps/api/src/core/accounts/types/account-capabilities.contract.ts) exposes the two capability reads with a required `Promise<AccountCapabilities>` result. [AccountsModule](../../../apps/api/src/core/accounts/accounts.module.ts) binds `ACCOUNT_CAPABILITIES_READER` to the existing UsersService instance. Workouts uses the injected token. The other consumers in the table use UsersService. Preserve the caller's `Prisma.TransactionClient`, the User `FOR UPDATE` followed by the optional TrainerProfile `FOR SHARE`, and the in-transaction authorization check before the write.

The canonical [OpenAPI](../../../apps/api/openapi/openapi.json) records `GET /users/me` as `UsersController_me`, `GET /users/me/capabilities` as `UsersController_myCapabilities`, and `GET /users/me/preferences/workouts` as `UsersController_myWorkoutPreferences`. Preserve those handler names, routes, operation IDs, response schemas, and exception mapping.

## Verification and proposed slices

Search the pinned tree from the repository root to reproduce the inventory and locate test doubles, integration references, and public type or token consumers.

```bash
base=3007c6e8bf16274a5a7c95ab35706283a8cfec2f
git grep -nE '\.(findMyCapabilitiesForWrite|findMyCapabilities|findMe|findMyWorkoutPreferences)\(' "$base" -- \
  'apps/api/src/**/*.ts' ':!**/*.spec.ts' ':!**/*.test.ts' \
  ':!apps/api/src/core/accounts/services/users.service.ts'
git grep -nE '\b(findMyCapabilitiesForWrite|findMyCapabilities|findMe|findMyWorkoutPreferences|AccountCapabilitiesReader|ACCOUNT_CAPABILITIES_READER)\b' \
  "$base" -- apps packages scripts docs
```

The audit inspected the 12 matching source test files, including [repository](../../../apps/api/src/core/accounts/test/users.repository.spec.ts), [required reads](../../../apps/api/src/core/accounts/test/users.service.spec.ts), and [token identity](../../../apps/api/src/core/accounts/test/users-module-boundaries.spec.ts) coverage. Five PostgreSQL integration test files directly reference the capability methods across Exercises and Workouts. Local focused Vitest filters passed 391 tests across 15 suites. The audit reviewed the existing PostgreSQL cases in source without running them locally.

1. Rename the two required self-account reads in the service and update the Shared Accounts controller calls and related unit tests. Keep the nullable repository method names and HTTP handlers.
2. Rename the two capability reads together. Update the public type, its implementation, all callers, test doubles, DI boundary assertions, integration references, and current module guides. Preserve the DI symbol, provider identity, exception behavior, and transaction handling. Verify the Accounts and consumer tests, API typecheck, PostgreSQL authorization and revocation regressions, and canonical OpenAPI and client parity.

Both slices remain open under [#919](https://github.com/sauron9521/gym-platform/issues/919).
