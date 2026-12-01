# FSD shared-layer import boundaries

The [client FSD ADR](../architecture/adr-011-client-fsd-boundaries.md) records the target slice boundaries and the inventory for all five clients.

Frontend ESLint checks enforce a one-way boundary from `src/shared` for absolute
`@/` imports and covered layer-specific alias spellings:

- Next Athlete, Trainer, Admin and Website: shared cannot import `entities`,
  `features`, `widgets`, `pages` or `app`.
- Expo Mobile: shared cannot import `entities`, `features`, `widgets`,
  `screens` or `app`.

Both package-barrel imports (for example, `@/features`) and nested imports
(for example, `@/features/some-feature`) are forbidden. Shared-to-shared
imports and third-party dependencies remain allowed.

The existing ESLint commands enforce these checks in affected CI.

This is an incremental rule, **not** a complete dependency graph validator.
Relative traversals and cross-feature imports need a later resolver-aware rule;
this guard alone does not prove full FSD compliance.

Athlete (`apps/athlete`) uses `@app/*`, `@features/*`, `@i18n/*`, `@shared/*` and `@widgets/*`. The unused legacy `@/*` mapping is retired from TypeScript and component Vitest; original retired specifiers are rejected by the required client gate. Registered slice entrypoint adoption and relative-import parity remain enforced.

Website (`apps/website`) uses `@app/*`, `@i18n/*`, `@shared/*` and `@widgets/*` with the same scoped root-alias retirement. Trainer, Admin and Mobile retain their existing sole `@/*` mappings. Shared ESLint still protects both spellings; synthetic negative fixtures intentionally retain their temporary mappings. See the [NR012 evidence](../architecture/naming/nr012-web-alias-retirement.md).

[The Athlete Exercises pilot](../audits/athlete-exercises-public-entrypoint-pilot-2026-12-01.md) documents the first public slice boundary and its on-demand Dependency Cruiser check.

## Required resolver-aware client gate

F01.6 adds `pnpm architecture:cruise:clients` to the existing required tooling-contracts CI job. It runs ten profiles across the five clients and enforces registered public entrypoints, internal barrel restrictions, layer direction, resolution, cycles and exact peer contracts. The [promotion evidence and peer review policy](../audits/client-boundary-enforcement-2026-12-01.md) describe its scope and limitations. The earlier ESLint rules remain in force; historical shadow profiles remain available for focused diagnostics.

The [NM07 acceptance record](../architecture/naming/nm07-client-acceptance.md) reconciles the completed boundary migration and its residual alias and semantic naming work.
