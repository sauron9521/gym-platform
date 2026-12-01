# Athlete remaining feature entrypoints — F01.5b/c

Reviewed [main `4eb8808f`](https://github.com/sauron9521/gym-platform/commit/4eb8808f1b462a614d5c70119995d53ba51d6986), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006). This follows [ADR-011](../architecture/adr-011-client-fsd-boundaries.md), the [Exercises pilot](athlete-exercises-public-entrypoint-pilot-2026-12-01.md) and the [Workouts slice](athlete-workouts-public-entrypoints-2026-12-01.md).

## Adopted public surfaces

All imports below are relative to the `@features/` alias; the root is the slice's `index.ts`.

| Slice             | Public entrypoints                                                                                            | Consumers                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| training-programs | root (trainer list), athlete, create, details                                                                 | Four protected routes                                 |
| trainer-athletes  | root (relationship list)                                                                                      | Athlete and trainer relationship routes               |
| notifications     | root (inbox), bell, session, settings                                                                         | Protected layout, inbox and settings routes           |
| profile           | root (editor), locale, client                                                                                 | Profile route, athlete shell and notification session |
| app-settings      | root (workout preferences)                                                                                    | Settings route                                        |
| auth              | root (sign-in), register, forgot-password, reset-password, verify-email, resend-verification, tokens, session | Public auth routes and Dashboard                      |

The route-specific entrypoints re-export only the original client components, leaving server-side route handling unchanged. The Auth tokens and session entrypoints expose pure functions separately from UI; the Profile client entrypoint exposes the existing browser query and error constructor. No implementation or API behavior changes. Internal imports stay direct.

The existing Notifications-to-Profile read dependency now uses the explicit client query contract. The Exercises browser query dependencies from Workouts and Training Programs also remain as previously adopted. These three scoped peer dependencies are intentional transitional contracts, not blanket peer-layer permission. Reassess ownership under F01.6; no peer dependency is introduced here. The athlete-shell test mocks the public locale entrypoint. Implementation-focused tests retain direct imports.

## Cumulative shadow evidence

The [configuration](../../apps/athlete/.dependency-cruiser.features-shadow.mjs) extends the Workouts and Exercises shadow rules with exact allowed entrypoints for all six remaining slices. The [fixture](../../apps/athlete/test/features-boundary.test.mjs) checks every new public entrypoint, internal imports, and private alias, relative, type-only and unlisted root imports per slice. All rules remain advisory; existing required gates are unchanged.

| Athlete source graph        | Reviewed main | Proposed |
| --------------------------- | ------------: | -------: |
| Owned modules               |           178 |      199 |
| Outgoing records            |           799 |      821 |
| Unresolved records          |             0 |        0 |
| Private entrypoint warnings |            23 |        0 |

The baseline contains four Training Programs, two Trainer Athletes, four Notifications, three Profile, one App Settings and nine Auth private incoming records. There are no remaining warnings in the cumulative eight-slice configuration. This is source-graph evidence, not an enforcement or full app acceptance claim.

```bash
pnpm exec depcruise --config apps/athlete/.dependency-cruiser.features-shadow.mjs \
  --output-type json apps/athlete/src
pnpm --filter @ovranto/athlete test
GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/athlete typecheck
GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/athlete build
```

Local Athlete tests passed (239 contract and 172 component), along with lint, typecheck, production build, documentation and workspace boundaries. The previous F01.5a local build and the proposed build have identical counts and summed unique emitted JavaScript entry file bytes for all 16 directly reviewed routes (including dashboard and the public auth routes). This compares existing build artifacts, not a fresh baseline rebuild or browser transfer measurements.

Trainer, Admin, Website and Mobile adoption and F01.6 enforcement remain separate follow-ups.
