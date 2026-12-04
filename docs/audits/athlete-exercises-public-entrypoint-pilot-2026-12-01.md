# Athlete Exercises public entrypoint pilot — F01.4

Reviewed [main `69d5b333`](https://github.com/sauron9521/gym-platform/commit/69d5b33363a47cc6203df6d455ae144c37714c97). This is the approved Dependency Cruiser pilot under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), following the [F01.3 evaluation](client-fsd-tooling-evaluation-2026-12-01.md) and [ADR-011](../architecture/adr-011-client-fsd-boundaries.md).

## Public surface

| Import                        | Named exports                                          | Consumers                                                          |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------ |
| `@features/exercises`         | `ExerciseCatalog`                                      | Server route for the exercise list                                 |
| `@features/exercises/create`  | `CreateExerciseForm`                                   | Server route for exercise creation                                 |
| `@features/exercises/details` | `ExerciseDetails`                                      | Server route for exercise details                                  |
| `@features/exercises/client`  | `exerciseListQueryOptions`, `ExerciseListRequestError` | Browser workout exercise picker and training program exercise form |

The two route-specific subpaths keep each page's existing client component boundary. A preliminary combined barrel caused the catalog page to reference all three route components and the browser query exports. The final public modules use explicit named exports with independent page references. `client.ts` has an explicit client directive. The UI implementations retain their existing directives. The five caller changes preserve route composition, authorization, query keys, and data handling.

The [shadow config](../../apps/athlete/.dependency-cruiser.exercises-shadow.mjs) extends the existing Dependency Cruiser configuration with a single warning rule for resolved imports from Athlete source into Exercises. It permits the four exact public files. The rule applies to relative paths, aliases and type-only imports. The hidden implementation remains directly imported within its owning slice. Component and contract tests may inspect implementation files under `apps/athlete/test`, outside this source rule. The [fixture](../../apps/athlete/test/exercises-boundary.test.mjs) verifies public imports, internal imports and warnings for private aliases, relative paths, types and unlisted root modules. The combined workspace gate retains its existing configuration.

## Local evidence

| Athlete source graph                | Reviewed main |  Pilot |
| ----------------------------------- | ------------: | -----: |
| Resolved app modules                |           169 |    173 |
| Outgoing records                    |           791 |    795 |
| Warnings for this boundary          |             5 |      0 |
| Resolved uses of the public surface |             0 |      5 |
| Unresolved source records           |             0 |      0 |
| Intra-app circular records          |             0 |      0 |
| One local JSON scan                 |        1.34 s | 1.40 s |

Compared production builds with the same API build origin and Next version. The numbers below sum unique JavaScript entry files listed in each route's client-reference manifest. They measure emitted files before compression.

| Route                           | Main bytes | Pilot bytes |
| ------------------------------- | ---------: | ----------: |
| `/exercises`                    |    320,330 |     320,330 |
| `/exercises/[id]`               |    376,878 |     376,878 |
| `/exercises/new`                |    371,185 |     371,185 |
| `/workouts/new`                 |    375,269 |     375,327 |
| `/trainer/programs/[programId]` |    407,691 |     407,745 |

The exercise routes each retain a reference to their original client UI module. The two picker routes retain the same number of entry chunks. These measurements describe the local build, including common chunks, and do not measure browser transfer times.

```bash
pnpm exec depcruise --config apps/athlete/.dependency-cruiser.exercises-shadow.mjs \
  --output-type err apps/athlete/src
pnpm --filter @ovranto/athlete test
GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/athlete typecheck
GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/athlete build
```

For a before/after graph comparison, run the same shadow configuration from each worktree root and select `--output-type json`. The warning rule is evaluated on demand. Follow-on slice adoption is F01.5. Promotion and CI enforcement stay in F01.6.
