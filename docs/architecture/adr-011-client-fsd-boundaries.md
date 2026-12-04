# ADR-011 — Client FSD boundaries

- Status: Owner-approved direction under [F01](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7227623131) and [F02](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7227732387). F01.1 records the decision and source inventory. Adoption and enforcement remain staged under [#1006](https://github.com/sauron9521/gym-platform/issues/1006).
- Baseline: [main `2494b33e`](https://github.com/sauron9521/gym-platform/commit/2494b33e2db3ff19785418630b46f46938548889), reviewed 2026-12-01.
- Related: [Frontend Standardization](../product-strategy/frontend-standardization-v1.md), [ADR-006](adr-006-shared-package-boundaries.md), [ADR-009](adr-009-client-state-management.md), [Naming N05/N09/N10](naming/README.md).

## Layer and slice ownership

Dependencies within an app flow down the following layers. Each layer is optional where the app has no code of that responsibility.

| Layer                              | Responsibility                                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `app`                              | Framework routes, layouts, navigation, application providers and runtime composition.                |
| `views` (Next) or `screens` (Expo) | Route-level UI and coordination for a screen that warrants its own module.                           |
| `widgets`                          | Self-contained composition of UI blocks used by routes or screens.                                   |
| `features`                         | Product scenarios and business UI, with feature-owned queries, state, forms and interactions.        |
| `entities`                         | App-local representations and UI for business entities when they have stable consumers.              |
| `shared`                           | App-local UI primitives, runtime adapters and technical helpers with no dependency on higher layers. |

Keep framework route files and their route-owned parameter handling, session checks, redirects, locale, metadata and loading/error behavior. Simple routes may compose lower layers directly. Use a view or screen when the route has substantial composition or interaction to move. API authorization and business transitions remain owned by NestJS. Preserve app-local internationalization adapters and [state ownership](adr-009-client-state-management.md).

Organize feature internals by responsibility (`ui`, `model`, `api`, `lib`, `config` where useful). Use explicit named and type-only exports from the adopted slice's `index.ts` for external consumers, and direct relative imports inside the slice. Apply layer direction to aliases and relative imports, including type-only imports. Compose peer slices from a higher layer by default. A necessary peer dependency must have an explicit contract and documented scope. Preserve ADR-006 application and workspace package boundaries.

### Runtime entrypoints

- Next routes use server rendering where appropriate and place `use client` at the interactive boundary. Request-cookie forwarding, private upstream configuration and server data loaders stay server-side. If a slice exposes both server and client behavior, give each a distinct entrypoint and keep server imports out of client entrypoint graphs. A filename suffix provides a convention. Validation relies on the import graph and relevant framework builds.
- Expo keeps route and platform resolution under Expo Router and Metro. Export native/browser surfaces separately when they differ, retaining deliberate `.web.ts(x)` variants. Keep native bearer transport and credentials lifecycle within their owning modules. A Next entrypoint never supplies an Expo runtime dependency.
- Use configured aliases only after verifying the relevant framework, TypeScript and test resolver. Keep aliases app-local and use workspace package exports for shared code.

## Source inventory

Counts cover tracked JavaScript and TypeScript files under each `src/`, including colocated tests and framework files. Aliases come from each app's `tsconfig.json`. All five retain `@/*`. No tracked `views` or `entities` layer was observed.

| App                                     | Observed source areas                               | Feature slices | Aliases in addition to `@/*`                                  | Index entrypoints                                                     |
| --------------------------------------- | --------------------------------------------------- | -------------: | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Athlete](../../apps/athlete/README.md) | app 27, features 114, i18n 2, shared 13, widgets 12 |              8 | `@app/*`, `@features/*`, `@i18n/*`, `@shared/*`, `@widgets/*` | None                                                                  |
| [Trainer](../../apps/trainer/README.md) | app 10, features 11, i18n 1, shared 12, widgets 1   |              3 | None                                                          | None                                                                  |
| [Admin](../../apps/admin/README.md)     | app 6, features 6, i18n 2, shared 8                 |              2 | None                                                          | None                                                                  |
| [Website](../../apps/website/README.md) | app 21, i18n 5, shared 16, widgets 8, root proxy 1  |              0 | `@app/*`, `@i18n/*`, `@shared/*`, `@widgets/*`                | Shared marketing UI                                                   |
| [Mobile](../../apps/mobile/README.md)   | app 18, features 85, screens 23, shared 23          |              9 | None                                                          | Four Expo route indexes and one shared UI provider with a web variant |

Athlete's feature slices cover app settings, auth, exercises, notifications, profile, trainer relationships, training programs and workouts. Trainer covers auth, notifications and training programs. Admin covers notifications and users. Mobile covers app settings, auth, exercises, notifications, profile, programs, progress, trainer relationships and workouts. No feature slice has a tracked root `index.ts` or `index.tsx`.

| App     | Representative route and runtime evidence                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Athlete | Protected workout details verifies the incoming session before composing feature UI. [Server session lookup](../../apps/athlete/src/shared/api/server-session.ts) and the [browser API adapter](../../apps/athlete/src/shared/api/client.ts) are separate files.                                                                                                                                                                                      |
| Trainer | The [workspace route](../../apps/trainer/src/app/workspace/page.tsx) composes live capability checks and reads. The [server API adapter](../../apps/trainer/src/shared/api/trainer-server-api.ts) handles request cookies and the trusted upstream.                                                                                                                                                                                                   |
| Admin   | The [users route](../../apps/admin/src/app/users/page.tsx) composes feature UI with [Admin session](../../apps/admin/src/shared/api/admin-session.ts) and [directory](../../apps/admin/src/shared/api/admin-directory.ts) reads on the server.                                                                                                                                                                                                        |
| Website | Localized pages compose widgets with locale and metadata handling. The [marketing entrypoint](../../apps/website/src/shared/ui/marketing/index.ts) exposes explicit shared UI exports. The [localization proxy](../../apps/website/src/proxy.ts) is a framework entrypoint.                                                                                                                                                                           |
| Mobile  | The workout details route passes router params to the [workout screen](../../apps/mobile/src/screens/workouts/ui/workout-details-screen.tsx). The [API adapter](../../apps/mobile/src/shared/api/client.ts) receives its token through a reader. The [shared provider](../../apps/mobile/src/shared/ui/gluestack/gluestack-ui-provider/index.tsx) has a [web variant](../../apps/mobile/src/shared/ui/gluestack/gluestack-ui-provider/index.web.tsx). |

## Existing checks and transition cases

The [shared-layer lint rule](../development/frontend-fsd-boundaries.md) covers specified absolute import patterns in `src/shared`. It does not resolve relative paths or check slice public APIs. The [workspace graph gate](../development/dependency-cruiser-pilot.md) handles named and relative workspace imports and configured resolved rules. Knip supplies unused-file and export diagnostics. F01.2 will measure the intra-app graph, including runtime and type-only paths. An example to classify is Mobile [progress queries](../../apps/mobile/src/features/progress/model/workout-summary-query.ts) importing Auth internals for account context and capability checks.

| Existing case                                                                                                                          | Owner and review point                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@/*` is the sole alias in Trainer, Admin and Mobile and a compatibility alias in Athlete and Website.                                 | Keep app-local resolution. Review alias and relative parity in #1006 F01.2 and the pilot before retiring any mapping.                                                          |
| Routes and features use deep imports where no slice entrypoint has been adopted.                                                       | Inventory source/target and separate runtime and type-only edges in F01.2. Keep existing route and auth behavior while moving pilot consumers to a narrow entrypoint in F01.4. |
| Expo route `index.tsx` files and platform overrides have framework semantics. Shared UI entrypoints are present in Website and Mobile. | Preserve these entrypoints. Verify both eligible runtimes when a pilot touches a platform override. Revisit a shared UI export only when its ownership or dependencies change. |

These transition cases record the current baseline. For a temporary rule exception proposed during the pilot, record the exact import or path, owner, rationale, risk, compensating check and expiry or review trigger under #1006. Existing required checks continue to apply.

## Verification and next slice

Reproduce the file and alias inventory from the pinned tree:

```bash
fsd_base=2494b33e2db3ff19785418630b46f46938548889
git ls-tree -r --name-only "$fsd_base" -- apps/{athlete,trainer,admin,website,mobile}/src
for app in athlete trainer admin website mobile; do
  git show "$fsd_base:apps/$app/tsconfig.json"
done
```

Ran the existing workspace graph check and lint for all five clients on the pinned revision. They passed. Trainer reports two unused-argument warnings in `test/trainer-sign-in.test.ts`. The source inventory samples boundaries without establishing complete import resolution, cycle freedom, bundle isolation or native-device behavior.

The [F01.2 client import graph baseline](../audits/client-import-graph-baseline-2026-12-01.md) records a resolver-aware import baseline for aliases and relative paths, classifies unresolved edges and cycles by runtime and type-only relationship, and reconciles cross-workspace findings with ADR-006. The [F01.3 tooling evaluation](../audits/client-fsd-tooling-evaluation-2026-12-01.md) compares the tools and proposes a pilot for owner selection. The F01.4 pilot and later CI ratchet follow that evidence.
