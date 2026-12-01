# Mobile remaining feature and screen entrypoints — F01.5h

Reviewed [main `16434e16`](https://github.com/sauron9521/gym-platform/commit/16434e16425f8364e7fcca4b36dbff4e2873d177), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), following [ADR-011](../architecture/adr-011-client-fsd-boundaries.md) and [Mobile Workouts/Programs adoption](mobile-workouts-programs-entrypoints-2026-12-01.md).

## Adopted surfaces

| Slice                      | Entrypoints                           |
| -------------------------- | ------------------------------------- |
| Features: App Settings     | root                                  |
| Features: Exercises        | root, picker                          |
| Features: Notifications    | root, count, bell, runtime, settings  |
| Features: Progress         | root, exercise, chart, personal-bests |
| Features: Trainer Athletes | root                                  |
| Screens: Exercises         | root                                  |
| Screens: Home              | root                                  |
| Screens: Profile           | root, edit, settings                  |
| Screens: Programs          | root, details                         |
| Screens: Progress          | root, exercise                        |
| Screens: Sign-in           | root                                  |
| Screens: Trainer Athletes  | root                                  |
| Screens: Workouts          | root, create, calendar, details       |

The 28 entrypoints use explicit named exports and type-only exports. Expo Router imports screen entrypoints without changing route files' parameter checks, access guards, or navigation. App settings and notification lifecycle composition remains in the root layout. Existing feature-owned runtime implementations, native notification ports, permission checks, and settings stores remain private. Internal Progress type import is now relative. Implementation-level tests and mocks retain their original targets.

All nine Mobile feature slices and eight screen slices are now covered by cumulative public-entrypoint profiles. Existing Auth peer contracts (41 records) and the Workouts-to-App-Settings dependency (one record) remain explicit public paths; peer policy review is deferred to F01.6. The scoped native graph has no upward layer edges.

## Cumulative shadow evidence

The [native profile](../../apps/mobile/.dependency-cruiser.slices-shadow.mjs) and [web profile](../../apps/mobile/.dependency-cruiser.slices-web-shadow.mjs) extend the Workouts/Programs profiles. The [fixtures](../../apps/mobile/test/remaining-slice-boundaries.test.mjs) exercise every new entrypoint and private alias, relative, type-only and unlisted-root imports.

| Metric                   | Native before / after | Web before / after |
| ------------------------ | --------------------: | -----------------: |
| Owned source modules     |             180 / 208 |          180 / 208 |
| Outgoing records         |             715 / 744 |          715 / 744 |
| Unresolved records       |                 0 / 0 |              0 / 0 |
| Feature private warnings |                21 / 0 |             21 / 0 |
| Screen private warnings  |                15 / 0 |             15 / 0 |
| Circular records         |                 0 / 0 |              0 / 0 |

These are resolver diagnostics, not complete Metro runtime or device evidence. All rules remain advisory. No required CI rule or dependency changes are included.

```bash
for config in slices slices-web; do
  pnpm exec depcruise --config apps/mobile/.dependency-cruiser.$config-shadow.mjs \
    --output-type json apps/mobile/src
done
pnpm --filter @ovranto/mobile test
pnpm --filter @ovranto/mobile lint
pnpm --filter @ovranto/mobile typecheck
pnpm --filter @ovranto/mobile build
```

Local Mobile checks passed: 171 contract tests (including two new resolver fixtures), 475 unit tests, lint, typecheck, workspace boundaries and documentation. Expo web and iOS JavaScript exports completed successfully. Physical-device E2E, APK/IPA generation and fresh bundle-size comparison are outside this refactor.

F01.6 will review cumulative client layer/peer contracts and enforcement before NM07 acceptance.
