# Athlete Workouts public entrypoints — F01.5a

Reviewed [main `8acf6677`](https://github.com/sauron9521/gym-platform/commit/8acf6677aa6c8c2ba78a04296c521f60020a674e), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), following the [Exercises pilot](athlete-exercises-public-entrypoint-pilot-2026-12-01.md) and [ADR-011](../architecture/adr-011-client-fsd-boundaries.md).

## Public surface

| Import                        | Named exports                                                                                                                             | Consumers             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `@features/workouts`          | `WorkoutsList`                                                                                                                            | Workout list route    |
| `@features/workouts/create`   | `CreateWorkoutForm`                                                                                                                       | Create route          |
| `@features/workouts/details`  | `WorkoutDetails`                                                                                                                          | Details route         |
| `@features/workouts/calendar` | `WorkoutCalendar`                                                                                                                         | Calendar route        |
| `@features/workouts/client`   | `WorkoutListRequestError`, `workoutListQueryOptions`, `nextPlannedWorkoutQueryOptions`, `formatWorkoutDate`, `getWorkoutListErrorMessage` | Six Dashboard modules |

Route-specific entrypoints retain the existing client component boundaries and server-owned route composition. The explicit client entrypoint contains only the browser query and list presentation exports used by Dashboard. Internal Workouts imports remain direct. The five Dashboard component tests now consume the public error constructor; implementation-focused tests retain direct imports. No query keys, request behavior, authorization, mutations, persistence or API contracts change.

## Shadow evidence

The [Workouts shadow configuration](../../apps/athlete/.dependency-cruiser.workouts-shadow.mjs) extends the Exercises configuration; both boundaries remain advisory. The [fixture](../../apps/athlete/test/workouts-boundary.test.mjs) checks exact public paths and private alias, relative, type-only and unlisted root paths. No required workspace rule is replaced.

| Athlete source graph       | Reviewed main | Proposed |
| -------------------------- | ------------: | -------: |
| Owned modules              |           173 |      178 |
| Outgoing records           |           795 |      799 |
| Unresolved records         |             0 |        0 |
| Incoming Workouts records  |            13 |       10 |
| Workouts private warnings  |            13 |        0 |
| Exercises private warnings |             0 |        0 |

Three duplicate incoming edges disappear because callers consolidate imports through the client entrypoint. Counts are graph records, not symbols. Tests outside source remain outside this advisory rule.

```bash
pnpm exec depcruise --config apps/athlete/.dependency-cruiser.workouts-shadow.mjs \
  --output-type json apps/athlete/src
pnpm --filter @ovranto/athlete test
GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/athlete typecheck
GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/athlete build
```

The Athlete suite passed 238 contract tests and 172 component tests; lint, typecheck, production build and the workspace graph check passed. Comparing the prior F01.4 local build (identical tracked Athlete and shared package source at this base) with the new build, the summed unique emitted JavaScript files from each route's client-reference manifest are unchanged: list 316,329 bytes, create 375,327, details 390,173, calendar 344,849 and dashboard 339,111. These are local build artifacts, not browser transfer measurements or a fresh rebuild of the baseline.

F01.5 continues with the next reviewed slice. Promotion and required CI enforcement remain F01.6.
