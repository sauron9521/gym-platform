# OVRANTO Naming & Terminology Strategy v1.0

Owner-approved N01–N10, including the N03 interfaces amendment, on 2026-11-30 (consolidated approval). This records target standards, not completed implementation. Owner GO covers the incremental naming work only; external contract changes, active infrastructure and release/Beta approval remain independent. Preserve ADR-006/007/009/010, existing dependency rules and security gates.

See the [registry and glossary](registry.md) and [migration roadmap and acceptance](migration-roadmap.md). Existing product strategy documents remain authoritative for product behavior.

See the [detailed naming and resolution inventory](inventory-2026-11-30.md) and [agent guidance](../../../AGENTS.md).

The [NM06-R3 Accounts lookup audit](nm06-r3-account-lookup-audit.md) records the required reads and their consumers.

## N01 — Naming & brand identity

| Rule | Standard                                           |
| ---- | -------------------------------------------------- |
| NP01 | One OVRANTO brand; technical identifier `ovranto`. |
| NP02 | English technical names.                           |
| NP03 | Name components by responsibility.                 |
| NP04 | Use one business term across apps.                 |
| NP05 | Avoid unclear abbreviations.                       |
| NP06 | Avoid redundant context.                           |
| NP07 | Do not bind business terms to libraries.           |
| NP08 | Separate internal names from external contracts.   |
| NP09 | Preserve historical accuracy.                      |
| NP10 | Migrate names in controlled increments.            |

## N02 — Application & shared package naming

| Rule | Standard                                                               |
| ---- | ---------------------------------------------------------------------- |
| AN01 | Name apps by product purpose.                                          |
| AN02 | Use kebab-case directories.                                            |
| AN03 | Align workspace names with directory names.                            |
| AN04 | Avoid unnecessary technology names.                                    |
| AN05 | Apps are independent run/deployment units.                             |
| AN06 | Name packages by responsibility.                                       |
| AN07 | No catch-all utils/helpers/common packages without defined boundaries. |
| AN08 | Do not duplicate package functionality.                                |
| AN09 | Do not create speculative apps/packages.                               |
| AN10 | Preserve external contracts and CI/CD compatibility.                   |

## N03 — Backend Core & business modules

| Rule | Standard                                                                |
| ---- | ----------------------------------------------------------------------- |
| BN01 | Name modules by business responsibility.                                |
| BN02 | Use kebab-case directories.                                             |
| BN03 | Use PascalCase classes.                                                 |
| BN04 | Resource collections may be plural.                                     |
| BN05 | Use domain terms for processes and capabilities.                        |
| BN06 | Do not name business modules after UI pages without distinct ownership. |
| BN07 | Match Nest feature module and directory names.                          |
| BN08 | Use consistent cross-platform business terminology.                     |
| BN09 | Internal rename must not alter external contracts.                      |
| BN10 | Splitting/merging modules requires separate architecture approval.      |

## N04 — Internal code naming

| Rule | Standard                                                        |
| ---- | --------------------------------------------------------------- |
| CN01 | Name by responsibility.                                         |
| CN02 | Semantic suffix describes behavior.                             |
| CN03 | Use kebab-case TypeScript filenames.                            |
| CN04 | Use PascalCase types/classes and camelCase functions/variables. |
| CN05 | Use meaningful boolean predicates.                              |
| CN06 | Use agreed business verbs.                                      |
| CN07 | Distinguish Service, UseCase, Facade.                           |
| CN08 | Distinguish Repository, Store, Adapter, Client.                 |
| CN09 | Distinguish Policy, Guard, Schema.                              |
| CN10 | Distinguish DTO, Input, Output, Result.                         |
| CN11 | Commands, Queries and Events do not mandate CQRS.               |
| CN12 | App-local first and pragmatic Clean Architecture.               |
| CN13 | Avoid unjustified generic abstractions.                         |
| CN14 | Preserve external contracts.                                    |
| CN15 | Automate objective conventions only.                            |

## N05 — Frontend & FSD

| Rule | Standard                                                |
| ---- | ------------------------------------------------------- |
| FN01 | Preserve FSD and current boundaries.                    |
| FN02 | Name slices by responsibility.                          |
| FN03 | Use standard segments.                                  |
| FN04 | React components use PascalCase.                        |
| FN05 | Files use kebab-case, subject to framework conventions. |
| FN06 | Use semantic UI suffixes.                               |
| FN07 | Prefix actual hooks with use.                           |
| FN08 | Standardize query keys/options/mutations.               |
| FN09 | Use domain-scoped Zustand stores.                       |
| FN10 | Standardize forms and validation.                       |
| FN11 | Use on* callback props and handle* local handlers.      |
| FN12 | Explicit server/client boundaries.                      |
| FN13 | Control public exports.                                 |
| FN14 | One cross-platform business vocabulary.                 |
| FN15 | App-local first.                                        |
| FN16 | Preserve framework conventions.                         |
| FN17 | Automate objective rules.                               |
| FN18 | Incremental behavior-preserving migration.              |

## N06 — REST, database & Prisma

| Rule | Standard                                                  |
| ---- | --------------------------------------------------------- |
| DN01 | REST resources use kebab-case.                            |
| DN02 | JSON and path/query parameters use camelCase.             |
| DN03 | Stable unique OpenAPI operationIds.                       |
| DN04 | Prisma models use PascalCase.                             |
| DN05 | Prisma fields use camelCase.                              |
| DN06 | Physical PostgreSQL names use snake_case for new objects. |
| DN07 | Separate logical and physical names.                      |
| DN08 | Standardize relation and foreign-key names.               |
| DN09 | Standardize indexes and constraints.                      |
| DN10 | Explicit measurement units.                               |
| DN11 | Standardize time and boolean names.                       |
| DN12 | Distinguish planned, actual, target and snapshot.         |
| DN13 | Keep persisted identifiers stable.                        |
| DN14 | Preserve applied migrations.                              |
| DN15 | Backward compatibility and Expand & Contract.             |
| DN16 | Verify OpenAPI drift and Prisma schema diff.              |
| DN17 | Separate owner GO for breaking changes.                   |
| DN18 | No cosmetic destructive migrations.                       |

## N07 — Infrastructure, DevOps & configuration

| Rule | Standard                                                    |
| ---- | ----------------------------------------------------------- |
| IN01 | Consistent environment identifiers.                         |
| IN02 | Separate environments and release channels.                 |
| IN03 | Standardize infrastructure resource names.                  |
| IN04 | Docker image and Compose naming.                            |
| IN05 | Identify immutable artifacts.                               |
| IN06 | OVRANTO_ prefix for custom configuration.                   |
| IN07 | Keep framework-specific variables.                          |
| IN08 | Separate config, secrets, product settings and preferences. |
| IN09 | Standardize workflow/job/artifact names.                    |
| IN10 | Branch names and Conventional Commits.                      |
| IN11 | Environment-scoped secrets.                                 |
| IN12 | Domain and DNS naming.                                      |
| IN13 | IaC naming.                                                 |
| IN14 | Resource labels and tags.                                   |
| IN15 | Observability naming.                                       |
| IN16 | Backup and storage naming.                                  |
| IN17 | Preserve external technical contracts.                      |
| IN18 | Migrate without data loss.                                  |
| IN19 | Preserve required CI gates.                                 |
| IN20 | Separate owner GO for active infrastructure changes.        |

## N08 — Documentation, glossary & governance

| Rule | Standard                               |
| ---- | -------------------------------------- |
| NG01 | Single source of truth.                |
| NG02 | Canonical business glossary.           |
| NG03 | Naming registry.                       |
| NG04 | Exception registry.                    |
| NG05 | Documentation naming convention.       |
| NG06 | English-first technical documentation. |
| NG07 | Decision traceability.                 |
| NG08 | AI-assisted development compliance.    |
| NG09 | Library-first enforcement.             |
| NG10 | Shadow mode for new checks.            |
| NG11 | Architecture ratchet.                  |
| NG12 | Risk-based classification.             |
| NG13 | Preserve external contracts.           |
| NG14 | Avoid duplicate issues/milestones.     |
| NG15 | Consolidated NM01–NM12 roadmap.        |
| NG16 | NA01–NA15 acceptance.                  |
| NG17 | Separate owner GO for risky changes.   |
| NG18 | Incremental PRs.                       |

## N09 — Import aliases & module resolution

| Rule | Standard                                         |
| ---- | ------------------------------------------------ |
| IA01 | Backend internal aliases use #.                  |
| IA02 | Frontend internal aliases use @.                 |
| IA03 | Workspace imports use @ovranto/*.                |
| IA04 | Aliases reflect architecture layers.             |
| IA05 | No unjustified duplicate aliases.                |
| IA06 | Enforce public APIs.                             |
| IA07 | Preserve FSD boundaries.                         |
| IA08 | Preserve backend dependency rules.               |
| IA09 | Prefer relative imports inside one module/slice. |
| IA10 | Consistent import grouping.                      |
| IA11 | Compile-time and runtime resolution parity.      |
| IA12 | No bypass of package exports.                    |
| IA13 | Library-first and existing architecture gates.   |
| IA14 | Migrate legacy aliases deliberately.             |
| IA15 | Prevent new violations with automated checks.    |

## N10 — Public API, barrels & export boundaries

| Rule | Standard                                          |
| ---- | ------------------------------------------------- |
| PA01 | Public API defines the architecture boundary.     |
| PA02 | Backend uses public-api.ts.                       |
| PA03 | Frontend/mobile use index.ts at slice boundaries. |
| PA04 | Workspace packages use package.json exports.      |
| PA05 | Prefer explicit exports.                          |
| PA06 | Use type-only exports for types.                  |
| PA07 | No layer-wide global barrels.                     |
| PA08 | No import through own barrel.                     |
| PA09 | Direct internal imports.                          |
| PA10 | Minimum necessary public contract.                |
| PA11 | Keep private implementation private.              |
| PA12 | Isolate server/client exports.                    |
| PA13 | Control side effects.                             |
| PA14 | Control circular dependencies.                    |
| PA15 | Justified generated-code exceptions.              |
| PA16 | ESM and runtime resolution compatibility.         |
| PA17 | Automated boundary checks.                        |
| PA18 | Incremental migration without breaking changes.   |

## Implementation conventions

- Target apps: api, athlete (web), trainer, admin, mobile, website (landing). Keep six existing shared package names under @ovranto; no speculative apps or packages. Keep apps, packages, tooling, infra, ops, scripts, docs and assets responsibilities distinct.
- API source: interfaces (public/shared/athlete/trainer/admin; no extra http nesting), core (11 existing modules), common, infra, mail. Rename auth to authentication, users to accounts, trainer-athletes to trainer-athlete-relationships; retain other eight names. Keep User and Profile terminology and Prisma User. Use AuthenticationModule with a library import alias if needed. No aggregate CoreModule, new domain split or automatic DI/HTTP change. Mail ownership remains an audit question.
- Service groups operations; UseCase represents one justified complex operation; Facade narrows a contract. Repository persists domain records; Store manages technical state; Adapter implements a port; Client talks to an external system; Provider supplies a capability. Policy defines domain rules; Guard enforces transport access; Schema validates structure. DTO is a boundary contract; Input/Output/Result describe application operations; Response describes API output. Entity, ValueObject, Mapper, Projection, Factory, Registry, Storage, Handler, Publisher, Dispatcher, Worker, Scheduler and Processor must describe actual responsibilities. No forced CQRS, entity or use-case proliferation.
- Semantic filenames such as publish-training-program.use-case.ts, accounts.service.ts, workout.select.ts and workout.schema.ts; preserve framework and generated filenames. PascalCase classes/types, camelCase functions/variables, UPPER_SNAKE_CASE static constants and DI tokens, is/has/can predicates. Prefer findById (optional), getById (required), list/findMany, create/update/delete/archive/restore/publish/assign/revoke/terminate/complete, validate/assert/derive/resolve/map/to/from with distinct semantics. No behavior changes just to match a name.
- FSD: app, pages/screens where applicable, widgets, features, entities, shared; no empty layers. Entity is a noun, feature a scenario/action, widget a self-contained block. Segments ui/model/api/lib/config; explicit slice index.ts. React suffixes Button/Card/Dialog/Sheet/Form/Table/List/Row/Panel/Section/Editor/Provider/Screen/Page/Skeleton/EmptyState as appropriate. Hooks useWorkout/useCompleteWorkout; workoutKeys, workoutDetailOptions, useWorkoutTimerStore, WorkoutTimerState/Actions, selectRemainingSeconds; createWorkoutFormSchema, CreateWorkoutFormValues, createWorkoutDefaultValues; on* props and handle* handlers. Keep TanStack Query server state, Zustand justified client state, nuqs URL state, RHF forms, local React state. Do not change persisted cache keys without compatibility review. Server-first and server-only/client boundaries remain enforced; .server/.client suffixes optional, not enforcement.
- REST plural kebab-case resources, explicit domain commands; retain all existing routes, operationIds and JSON contracts. Prisma singular PascalCase models, camelCase fields, UPPER_SNAKE_CASE enum members; physical snake_case tables/columns, new enum type mapping as appropriate. Preserve existing database enum names and raw SQL. Foreign keys roleId / role_id; use conventional _pkey/_fkey/_key/_idx/_check, meaningful names within PostgreSQL's default 63-byte limit. Prefer At timestamp suffix and units Kg/Cm/Seconds/Meters; planned/actual/target/estimated/previous/snapshot are distinct. TrainerAthlete logical rename is candidate only; preserve physical trainer_athletes and assess generated clients, enum mappings and raw predicates first. Event, permission, error, notification and flag identifiers are stable; proposed new formats (workout.completed, WORKOUT_NOT_FOUND, workouts:read, workouts.rest-timer) yield to existing owning registries.
- Environments development/test/staging/production; short dev/test/stg/prod. Release channels preview/staging/beta/stable independent of NODE_ENV. Resources ovranto-prod-app-01 etc.; images ovranto-api/athlete/trainer/admin/website, worker only if approved; Compose projects ovranto-dev/test/stg/prod, services api/athlete/trainer/admin/website/postgres/redis/proxy/migrate, worker conditional. Prefer Compose-managed container names. GHCR immutable commit/release tags and digest promotion. Never rename active volumes, databases, buckets, keys or registry references without migration plan. Custom OVRANTO_ variables, explicit units, framework exceptions DATABASE_URL, TEST_DATABASE_URL, NODE_ENV, POSTGRES__, NEXT_PUBLIC__, EXPO_PUBLIC_*, GITHUB_TOKEN; no secrets in public bundles. Central Zod validation, fail-fast. Same secret names with isolated environment values and least privilege. Required status checks must remain functional during workflow/job rename. Main trunk; feat/fix/refactor/docs/infra/test/chore/hotfix branches, Conventional Commits. DNS candidates app/trainer/admin/api/status.ovranto.com, staging and nested staging counterparts; verify existing routing and TLS first. IaC kebab-case modules, snake_case logical resources/variables/outputs, separate state and no destructive address rename. Labels project/environment/component/managed-by/region/role. Own metrics ovranto_ with units and bounded cardinality; preserve standard library metrics; coordinate alerts and dashboards. Structured logs service/environment/release/requestId/event, never secrets. UTC backup names, environment isolation; retain restore/retention policy. No infrastructure purchase or provisioning authorized by this standard.
- Backend #core/_, #interfaces/_, #common/_, #infra/_; retain #prisma/_; #mail/_ pending ownership audit. The retired #src/* alias is forbidden; root AppModule uses explicit relative ESM imports. Frontend @app/_, @pages/_, @screens/_, @widgets/_, @features/_, @entities/_, @shared/_, @i18n/_ only where layer exists; migrate @/* deliberately. Use Node ESM package imports and TypeScript resolution consistently, Next/Metro and test/tooling parity. Import groups: node builtins, external, workspace, architecture aliases, relative; preserve side-effect order. Across feature boundaries use public contracts, within a module/slice direct imports; no package source deep imports.
- Backend public-api.ts is the application contract; feature .module.ts is separate DI composition. Frontend slice index.ts, shared segment entrypoints only as needed; server.ts/client.ts only for real distinct boundaries, enforce server-only and use client semantics. Workspace package exports are authoritative including explicit subpaths and CSS. Explicit named and type-only exports; no global mega barrels, own-barrel imports or automatic index.ts in every folder. Wildcards only justified generated/controlled exceptions; verify side effects, dependency cycles and server/client builds. Do not delete public exports solely from unused-code reports.

## Governance

Technical docs, code, comments, Issues, PRs and commit messages are English-first; owner discussion in Ukrainian and glossary/UI EN/UA. Follow the existing [documentation maintenance guide](../../documentation-maintenance.md). Keep registry lifecycle Proposed, Approved, Planned, Migrating, Accepted; record evidence and exceptions. AI agents must read applicable standards, verify main, respect one-task PRs and never change external contracts without approval. Add concise AGENTS.md guidance only after checking actual repository conventions; no duplicate full standards.

NC01 local symbol and NC02 internal file/class: code review; NC03 architectural module/package: approved roadmap or owner GO; NC04 external API/persisted/mobile contract and NC05 active infra/physical DB/DNS: separate owner GO, compatibility and migration plan. Reuse existing ESLint/Oxlint, TypeScript, Dependency Cruiser, AST checks, Knip, OpenAPI/oasdiff, Prisma diff and docs checks. Shadow mode, baseline, remediation, enforcement and ratchet; never weaken existing gates or invent a universal naming engine.
