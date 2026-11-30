# ADR-010 — ABI06f1 Workouts boundary inventory

- **Baseline:** [f1ceee9](https://github.com/sauron9521/gym-platform/commit/f1ceee98d62d51fc99592a51882ed91ae887325e), after #1070.
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), [ADR-010](adr-010-segregated-api-interfaces.md), [ABI06e review](adr-010-abi06e-migration-review.md).

## Routes and consumers

All ten operations are registered by WorkoutsController under `/workouts`. Each requires authentication, and OpenAPI declares the `accessToken` or `sessionCookie` security schemes and the `Workouts` tag. All ten belong in Athlete API under the existing capability and ownership rules.

| Method and path                   | Operation ID                           | Status | Requests/min | In-repo app consumers |
| --------------------------------- | -------------------------------------- | ------ | ------------ | --------------------- |
| POST /workouts                    | `WorkoutsController_create`            | 201    | 10           | Web, Mobile           |
| GET /workouts                     | `WorkoutsController_findMany`          | 200    | 60           | Web, Mobile           |
| GET /workouts/{id}                | `WorkoutsController_findOne`           | 200    | 60           | Web, Mobile           |
| GET /workouts/{id}/export         | `WorkoutsController_exportCompleted`   | 200    | 60           | HTTP tests            |
| PATCH /workouts/{id}              | `WorkoutsController_update`            | 200    | 10           | Web, Mobile           |
| POST /workouts/{id}/start         | `WorkoutsController_start`             | 200    | 10           | Web, Mobile           |
| PATCH /workouts/{id}/sets/{setId} | `WorkoutsController_updateSet`         | 200    | 120          | Web, Mobile           |
| POST /workouts/{id}/complete      | `WorkoutsController_complete`          | 200    | 10           | Web, Mobile           |
| POST /workouts/{id}/cancel        | `WorkoutsController_cancel`            | 200    | 10           | Web, Mobile           |
| POST /workouts/from-program       | `WorkoutsController_createFromProgram` | 201    | 10           | Mobile                |

Budgets use the existing default throttler and one-minute window. Preserve the inherited 10-request budget, the three explicit read overrides and the 120-request set-write override. Preserve historical buckets based on controller and handler names. The export route has existing HTTP coverage and a generated SDK contract. The inventory found no direct shipped app call to it.

The list serves history, planned workouts and calendars. Mobile reminder snapshots also use it. Preserve full and summary projections, pagination, default ordering and opt-in schedule or completion sorting. Preserve the locale-aware completed export, UUID parameter schemas, the optional `Idempotency-Key` on both creation paths and the existing response schemas. Keep Workout Analytics in its existing Athlete adapter.

## Application and persistence boundaries

- WorkoutsModule imports ExercisesModule, TrainerAthletesModule and UsersModule. It exports only WorkoutsService as a Nest provider. WorkoutsController injects only that service. The four repository providers stay private.
- The existing TypeScript public API exposes the pure `assertWorkoutAthlete` policy and `WorkoutActor` type for Workout Analytics. Before relocating the controller, expose the existing service and exact DTO, schema and type identities consumed by this adapter. Preserve the existing policy export and the Nest provider export. Response schemas continue to come from the existing OpenAPI contracts.
- The service checks current persisted athlete capability and scopes reads to the acting athlete. Existing write-time checks, linked-assignment eligibility, ownership and lifecycle validation remain in the service and repositories. Keep the atomic completion and set-write conflict behavior, idempotent creation, and serialization with assignment or relationship transitions.
- The current method and path combinations do not collide. `POST /workouts/from-program` is a two-segment literal with no `POST /workouts/:id` peer. `GET /workouts/:id` and its export subpath differ in segment count. Confirm the actual Express registration still exposes ten unique pairs after the move.

## Proposed implementation sequence

1. **ABI06f2.** Prepare the adapter's public application contract and explicitly pin the ten published operation IDs and historical throttle keys. Verify full OpenAPI equality and regenerate the same client declarations.
2. **ABI06f3.** Move the single controller and its tests together to Athlete API. Register exactly one controller instance against the existing WorkoutsModule provider. Record exact relocations for the controller, controller spec and registry spec with their original filenames. Update the central rate-limit test import.
3. **ABI06f4.** Review the cumulative change against the pinned baseline. Verify real Nest composition, actual route ownership, owner scoping, export, throttling, idempotency, set updates and concurrent lifecycle transitions. Run the existing Workouts HTTP and PostgreSQL repository suites and affected client CI.

The baseline canonical OpenAPI has 95 paths and 117 unique operation IDs. ABI06f1 records the inventory and sequence. ABI07 composition and ABI08 acceptance remain separate.
