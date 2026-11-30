# Architecture composition baseline — 2026-11-30 (SA01a)

Reviewed main: [64696dc](https://github.com/sauron9521/gym-platform/commit/64696dcace753034a101039fd79a52ef665ee908), after #1090. Owner: [#918](https://github.com/sauron9521/gym-platform/issues/918), E14 #354. This is a bounded source-level composition inventory, not the full resolved import graph or runtime acceptance. It complements the [AG01–AG10 strategy](../product-strategy/architecture-governance-strategy-v1.md) and [NM01 inventory](../architecture/naming/inventory-2026-11-30.md); it does not replace them.

## Observed API composition

Read AppModule, all five audience root module declarations, the eleven business module declarations and their public-api.ts files, and canonical OpenAPI directly at the pinned revision.

- One AppModule imports the five audience roots: Public, Shared, Athlete, Trainer and Admin. No direct business-module import is declared in its Nest imports array. The AuthNoStoreMiddleware is imported through the Auth public API; this is not a business-module registration.
- Audience roots declare 3 Public, 8 Shared, 5 Athlete, 2 Trainer and 4 Admin leaf module imports (22 total). These are composition edges, not counts of HTTP routes.
- All 11 inspected business modules under apps/api/src/core declare empty controller arrays and have a public-api.ts file.
- The inspected business-module declarations export 24 provider entries in total. This is not a count of TypeScript symbols exported by public-api.ts or of actual consumer usage.
- Checked-in OpenAPI contains 95 paths, 117 HTTP operations and 117 distinct operation IDs. The ABI08 acceptance record provides earlier runtime registration evidence; this readback does not prove actual route registration on the reviewed SHA.
- Existing dependency-cruiser configuration declares 11 forbidden rules and enables type-only analysis before compilation. The API feature-dependency checker explicitly opts in training-programs, workouts and trainer-athletes for inner-layer checks. These are configuration observations, not a fresh guard run or a claim that only three features have inner layers.

## Direct business-module composition graph

The following edges are Nest feature-module imports in the inspected module declarations. Exclude external packages and common/infra modules from this graph. A dash means no direct business-module import was observed in that declaration.

- auth: users.
- users: none.
- exercises: trainer-athletes, users.
- body-measurements: none.
- workouts: exercises, trainer-athletes, users.
- workout-analytics: users.
- trainer-athletes: users.
- training-programs: exercises, trainer-athletes, users.
- trainer-onboarding: none.
- account-deletion-requests: none.
- notifications: none.

There are 11 vertices and 11 directed edges in this bounded graph. No directed cycle exists in the listed edges. Users has six incoming edges, trainer-athletes three and exercises two. Workouts and training-programs each have three outgoing edges. This is a composition-level coupling baseline only: source imports, type-only dependencies, transitive provider resolution, database ownership and runtime communication require separate analysis. Do not use these counts as an automatic refactoring threshold.

## Concrete follow-ups and existing owners

- [#919](https://github.com/sauron9521/gym-platform/issues/919): apps/api/src/core/workouts/services/workouts.service.ts imports ExercisesService and TrainerAthletesService from their public-api entrypoints, but UsersService from the users/services/users.service path. This is a known candidate for a narrower contract, not a newly established guard violation. Inspect actual operations and provider identity before choosing a contract; preserve auth, transaction and API behavior.
- [#920](https://github.com/sauron9521/gym-platform/issues/920): apps/api/scripts/check-feature-dependencies.mjs opts in three named features for inner-layer rules. Inventory newly introduced application/domain folders and test fixtures before changing the opt-in policy. No blanket clean-architecture migration.
- [#370](https://github.com/sauron9521/gym-platform/issues/370): reconcile actual shared package consumers and exports with ADR-006, using NM01 evidence as historical input. Do not duplicate naming work.
- [#921](https://github.com/sauron9521/gym-platform/issues/921): users.module.ts registers AvatarDiskStorage and AvatarOrphanCleanupService. The disk adapter performs local filesystem reads/writes/deletes; shared storage behavior is not proven. The cleanup scheduler uses waitForCompletion, which is not by itself a cross-process lock. Assess storage and distributed cleanup with the existing owners.
- [#922](https://github.com/sauron9521/gym-platform/issues/922): apps/api/src/infra/database/prisma.service.ts configures a default max pool of 10, connect timeout 5000 ms and idle timeout 10000 ms. It disconnects in onApplicationShutdown. Auth cleanup uses a dedicated PostgreSQL session-level advisory lock in auth-cleanup-lock.service.ts; include that connection in the aggregate budget. No new pooling implementation or measured capacity claim.
- [#569](https://github.com/sauron9521/gym-platform/issues/569) and [#923](https://github.com/sauron9521/gym-platform/issues/923): notifications.module.ts registers OutboxDispatchService. Its scheduler checks a feature flag and draining state, and calls the repository claim/process/retry operations. Retain the existing dispatcher and lease semantics; prove cross-instance behavior separately.
- [#923](https://github.com/sauron9521/gym-platform/issues/923): apps/api/src/main.ts enables shutdown hooks. The observed hooks, pool settings, locks and flags are implementation evidence only, not proof of successful draining, session revocation, Redis fail-closed behavior or correct multi-instance execution.

## Reproduce and extend

Use a clean checkout of the reviewed SHA and its pinned pnpm version. Read the same module declarations and public API files. The module graph above is derived from the literal Nest imports arrays and their local module bindings; it is not a second scanner. Reuse existing tooling for the resolved graph and guard evidence.

```bash
git rev-parse HEAD
git ls-files 'apps/api/src/core/*/*.module.ts'
git ls-files 'apps/api/src/core/*/public-api.ts'
git ls-files 'apps/api/src/api/*/*-api.module.ts'
pnpm architecture:cruise
pnpm architecture:cruise:boundaries
pnpm --filter @gym/api architecture:check
pnpm --filter @gym/api architecture:deps
pnpm --filter @gym/api test:architecture
```

For the next baseline slice, use dependency-cruiser JSON output and the existing API import parser with the same resolution settings to inventory runtime/type-only source edges, private/deep imports, public exports, actual inner-layer coverage, cycles and exceptions. Capture unresolved specifiers and scope limitations separately, including tests and generated paths. Keep output as review evidence; do not add a competing scanner or change enforcement. Re-pin main and reconcile active naming slices before running.

## Acceptance and limitations

The previously merged #1090 head passed CI and Web / Integration E2E. This review used GitHub source readback only because the local device was offline. The above reproduction commands, fresh local tests, full dependency graph and runtime/scalability experiments were not executed in this slice.

SA01 remains open: full graph, explicit exception inventory, process-local state and external-resource inventory, runtime verification and cumulative evidence reconciliation are still required. Findings are candidates assigned to existing owners, not new issues or changes to their priorities. No code, schema, infrastructure, enforcement or release changes. Beta and production acceptance remain independent under #352.
