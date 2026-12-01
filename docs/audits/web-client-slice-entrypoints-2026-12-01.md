# Trainer, Admin and Website slice entrypoints — F01.5d/e

Reviewed [main `f85a0f70`](https://github.com/sauron9521/gym-platform/commit/f85a0f700a40ea48bb88d8674243ef8414e91e7c), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), following [ADR-011](../architecture/adr-011-client-fsd-boundaries.md) and [Athlete adoption](athlete-feature-entrypoints-2026-12-01.md).

## Adopted surfaces

| App     | Slice                      | Entrypoints         |
| ------- | -------------------------- | ------------------- |
| Trainer | features/auth              | root, sign-out      |
| Trainer | features/notifications     | root, bell, session |
| Trainer | features/training-programs | root                |
| Trainer | widgets/trainer-shell      | root                |
| Admin   | features/notifications     | root, bell, session |
| Admin   | features/users             | root                |
| Website | widgets/analytics          | root                |
| Website | widgets/applications       | root                |
| Website | widgets/content            | root                |
| Website | widgets/home               | root                |
| Website | widgets/layout             | root, footer        |

Use existing app aliases: `@/` for Trainer and Admin and `@widgets/` for Website. Exports are explicit; Admin's DirectoryCopy is a type-only export. Auth routes, private session checks, server loaders, browser notification providers and the original client component boundaries stay unchanged. Website server-rendered widgets remain server-rendered. Implementation tests retain direct imports; Admin route tests mock the public bell entrypoint.

Website has no feature slices. Adopt its five existing widget boundaries instead, preserving the existing footer-to-analytics peer dependency via the public contract; review this peer composition in F01.6. The localized features route's existing import of the unlocalized route is outside these slice rules and remains a separate route-composition follow-up. No new layer, alias or peer dependency is introduced.

## Resolver evidence

The [shared profile builder](../../tooling/config/client-entrypoint-shadow.mjs) uses the existing Dependency Cruiser base rules and one app-local TypeScript resolver per run. Three app-specific profiles define the exact paths. The [fixtures](../../scripts/client-web-entrypoints.test.mjs) cover each approved entrypoint, internal imports and negative alias, relative, type-only and unlisted root imports. Rules remain advisory; required CI gates are unchanged.

| App     | Owned modules before / after | Outgoing records before / after | Private warnings before / after | Unresolved before / after |
| ------- | ---------------------------: | ------------------------------: | ------------------------------: | ------------------------: |
| Trainer |                      36 / 43 |                       133 / 140 |                           9 / 0 |                     0 / 0 |
| Admin   |                      23 / 27 |                         85 / 90 |                           7 / 0 |                     0 / 0 |
| Website |                      52 / 58 |                       152 / 158 |                           8 / 0 |                     0 / 0 |

Counts describe the scoped source graph. No circular dependency records are reported in these runs. The existing Athlete profiles are retained unchanged.

```bash
for app in trainer admin website; do
  pnpm exec depcruise --config apps/$app/.dependency-cruiser.slices-shadow.mjs \
    --output-type json apps/$app/src
  pnpm --filter @ovranto/$app test
  pnpm --filter @ovranto/$app lint
  GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/$app typecheck
  GYM_API_INTERNAL_URL=http://127.0.0.1:3001 pnpm --filter @ovranto/$app build
done
pnpm test:tooling scripts/client-web-entrypoints.test.mjs
```

Local checks passed for all three applications: 203 Trainer tests, 75 Admin tests, 84 Website tests, lint, typecheck and production builds. The three resolver fixtures, workspace boundary check and documentation checks also passed. Trainer lint retains two pre-existing unused-argument warnings in the sign-in test. No new bundle-size baseline or browser E2E was measured locally.

Mobile adoption and F01.6 enforcement remain separate follow-ups.
