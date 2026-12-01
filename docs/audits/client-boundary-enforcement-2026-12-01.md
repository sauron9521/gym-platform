# Client boundary enforcement — F01.6

Reviewed [main `2b96e348`](https://github.com/sauron9521/gym-platform/commit/2b96e348930e0687b9a0b73bac646bd5bceeaaae) after [F01.5h](mobile-remaining-slice-entrypoints-2026-12-01.md), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006) and [ADR-011](../architecture/adr-011-client-fsd-boundaries.md).

## Promotion scope

Three Athlete widget slices receive their remaining narrow public entrypoints (Athlete Shell, Dashboard and Home). The [client boundary configuration](../../tooling/config/client-boundaries.mjs) reuses the cumulative shadow rules rather than duplicating their path predicates. Historical shadow profiles and fixtures remain reproducible. Required profiles use each app's existing TypeScript configuration: Next server/browser for four web apps, Expo native/web for Mobile.

The [client boundary gate](../../scripts/client-boundaries.mjs) applies these rules:

- External consumers may use only the registered public entrypoints of a slice; private alias, relative, type-only and dynamic imports are covered.
- Private implementation files cannot import their own public entrypoint.
- Layer dependencies flow downward, with app-local i18n alongside shared technical code. Framework root files retain their framework ownership.
- Unresolved source imports and circular records within an app fail.
- New slices require explicit registered public surfaces; layer-root global barrels are disallowed.
- Peer records require the exact consumer, resolved target and type-only/value kind in the peer registry. Removed records require allowance cleanup.

Dependency Cruiser provides the resolved graph and declarative diagnostics. The runner validates JSON error counts (the JSON reporter itself returns zero for rule violations), checks the peer ratchet and fails closed on failed parsing, missing sources or invalid graphs. Production source roots are scoped to the five existing clients; implementation test directories outside src retain access to implementation details. Existing workspace/backend rules and shared-layer ESLint restrictions are unchanged.

## Scoped peer contract ratchet

The [registry](../../tooling/config/client-peer-contracts.json) contains 46 existing records, not blanket slice-to-slice permissions. It is a transitional review baseline, not a new authorization model.

| Reason             | Scope and rationale                                                                                                   | Review owner and trigger                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| verified-session   | Mobile Auth context, capability checks and lifecycle contracts; preserve verified-account and private-data boundaries | Mobile/Auth owners: before changing session, grants or private-data composition |
| workout-preference | Mobile Workouts previous-set hints depend on App Settings selection                                                   | Workouts/App Settings owners: when preference ownership changes                 |
| verified-profile   | Athlete Notifications inbox session reads Profile query contract                                                      | Athlete/Profile owners: when session/profile composition changes                |
| exercise-catalog   | Athlete Workouts and Training Programs exercise pickers use Exercises query contract                                  | Athlete feature owners: when catalog ownership or picker composition changes    |
| site-analytics     | Website footer uses analytics widget public contract                                                                  | Website owner: when consent/analytics composition changes                       |

Risk: a public contract can still increase coupling or expose sensitive state if its behavior changes. Compensating checks are exact source/target/kind matching, registered entrypoints, direction/cycle checks, existing authorization/consent/runtime tests and review of modifications. A new allowance or expansion requires explicit architecture review; no automatic regeneration. Delete unused allowances when their consumers change. Reconsider composition from a higher layer or a genuinely shared lower-level contract rather than widening a peer permission.

## Measured graph

Before: all ten profiles had zero unresolved and circular records; 46 distinct peer records, each reproduced in both relevant runtime variants. The three Athlete widget imports were outside the earlier feature-only scope. After adding their entrypoints and promoting rules:

| Application | Owned modules per profile | Outgoing records per profile | Peer records per profile | Errors per profile |
| ----------- | ------------------------: | ---------------------------: | -----------------------: | -----------------: |
| Athlete     |                       202 |                          824 |                        3 |                  0 |
| Trainer     |                        43 |                          140 |                        0 |                  0 |
| Admin       |                        27 |                           90 |                        0 |                  0 |
| Website     |                        58 |                          158 |                        1 |                  0 |
| Mobile      |                       208 |                          744 |                       42 |                  0 |

Run locally from the repository root:

```bash
pnpm architecture:cruise:clients
pnpm test:tooling scripts/client-boundaries.test.mjs
pnpm architecture:cruise:boundaries
```

The command is added unconditionally to the existing required tooling-contracts CI job, whose result is already checked by Quality / Node 24. No branch-protection settings are changed. Fixtures verify positive and negative edges, both runtime profile families, peer type/value escalation, stale allowances, and the CI contract. The static graph does not reproduce the complete Next RSC/Metro bundler, arbitrary computed dynamic imports or actual device/browser runtime. Existing framework builds and E2E gates are independent. Local verification passed: 551 root tooling tests (including seven gate fixtures), 239 Athlete contract and 172 component tests, Athlete lint/typecheck/production build, workspace boundaries, the ten client profiles and documentation checks. The initial negative fixtures identified the JSON reporter exit-status distinction, corrected before the final run. Final NM07 acceptance remains a separate review after the required CI succeeds.
