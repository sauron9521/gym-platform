# Current system context and architecture maps — AM01–AM10

Source snapshot: [64da6a8](https://github.com/sauron9521/ovranto/commit/64da6a8f3cb305aa51bd3ba4685046b65a2bbb3a), 2026-12-03. Owner roadmap [#380](https://github.com/sauron9521/ovranto/issues/380). This is DOC03 under [AG09](../product-strategy/architecture-governance-strategy-v1.md), not a new ADR. Existing contracts, application READMEs, schemas and runtime inventories remain canonical. The views distinguish source/configured architecture from deployment and acceptance.

## AM01 — System context (C4 level 1)

```mermaid
flowchart LR
    Athlete["Athlete"] --> Platform["OVRANTO"]
    Trainer["Trainer"] --> Platform
    Admin["Authorized administrator"] --> Platform
    Visitor["Public visitor"] --> Platform
    Platform --> Mail["Configured SMTP service"]
```

Athletes manage workouts and progress; trainers manage training programs and relationships; administrators use an isolated management surface; visitors use the promotional website. External email transport is configured, not evidence of successful delivery. See [product ownership](adr-005-product-ownership-trainer-migration.md) and [privacy and data ownership](../product-strategy/s03-privacy-data-ownership-v1.md).

## AM02 — Application and container ownership (C4 level 2)

```mermaid
flowchart LR
    A["Athlete web (Next.js)"] --> API["NestJS API modular monolith"]
    M["Athlete mobile (Expo)"] --> API
    T["Trainer web (Next.js)"] --> API
    D["Admin web (Next.js)"] --> API
    W["Website (Next.js)"]
    API --> PG["PostgreSQL (Prisma)"]
    API -. configured .-> Redis["Redis throttling"]
    API --> Files["Avatar disk storage"]
    API -. configured .-> SMTP["SMTP"]
```

The website is shown as a separate promotional application, not a claim about every external website integration. Web and native authentication adapters are app-owned. API is the only backend authority for persisted business transitions. Shared packages are build/source dependencies, not independently deployed services. Redis is conditional, and avatar storage is not assumed shared between replicas.

| Application | Responsibility and source                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------- |
| API         | [apps/api](../../apps/api/README.md): HTTP, authorization, persisted transitions, job composition. |
| Athlete     | [apps/athlete](../../apps/athlete/README.md): athlete web experience.                              |
| Mobile      | [apps/mobile](../../apps/mobile/README.md): athlete native/web client.                             |
| Trainer     | [apps/trainer](../../apps/trainer/README.md): trainer workflows.                                   |
| Admin       | [apps/admin](../../apps/admin/README.md): authorized administrative workflows.                     |
| Website     | [apps/website](../../apps/website/README.md): public promotional experience.                       |

## AM03 — Backend domain and module map

The eleven observed Core feature directories and Nest modules under apps/api/src/core are shown in the responsibility table below. Root composition uses AppModule; audience modules import Core providers. This is not a complete service-to-service or transaction call graph.

| Core feature                  | Responsibility / persisted source family                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| accounts                      | Account/profile state, avatar, account capabilities; users, profiles, admin-account-audit schema families. |
| authentication                | Sessions, credentials, tokens, MFA; session, auth-token, mfa schemas and account contract.                 |
| account-deletion-requests     | Deletion request lifecycle; AccountDeletionRequest in users schema.                                        |
| trainer-onboarding            | Trainer application lifecycle; profiles schema (TrainerApplication/TrainerProfile).                        |
| trainer-athlete-relationships | Trainer–athlete association and access context; trainer-athletes schema.                                   |
| exercises                     | Catalog, visibility and exercise access; exercises schema.                                                 |
| training-programs             | Program versions, workouts, exercises, sets and assignments; training-programs schema.                     |
| workouts                      | Actual workouts, exercise/set records and completion; workouts schema.                                     |
| workout-analytics             | Workout read projections and progress; no separate analytics schema observed.                              |
| body-measurements             | Body measurement records; body-measurements schema.                                                        |
| notifications                 | Settings, inbox, outbox, delivery and retention; notifications schema.                                     |

See [Pragmatic Clean Architecture](adr-007-pragmatic-clean-architecture.md), [ABI08](adr-010-abi08-final-acceptance.md) and the [public contract reconciliation](../audits/architecture-public-contracts-reconciliation-2026-12-02.md).

## AM04 — API interfaces

The root imports five audiences under apps/api/src/interfaces. These are logical entrypoints in the same API process, not separate API services or independent databases.

| Audience | Observed aggregate module composition                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| public   | Accounts, Authentication, Exercises                                                                                                         |
| shared   | Accounts, Authentication, Trainer Onboarding, Notifications, Account Deletion Requests, Trainer Relationships, Exercises, Training Programs |
| athlete  | Body Measurements, Workout Analytics, Exercises, Training Programs, Workouts                                                                |
| trainer  | Trainer Relationships, Training Programs                                                                                                    |
| admin    | Accounts, Authentication, Trainer Onboarding, Notifications                                                                                 |

See [ADR-010](adr-010-segregated-api-interfaces.md). Audience separation alone is not an authorization check; guards, actor scope and resource policies remain authoritative.

## AM05 — Shared consumer matrix

Use [ADR-006 current consumer review](adr-006-shared-package-boundaries.md#aar156--current-consumer-and-compatibility-review) as the current matrix rather than duplicating its counts and exports. Six packages have at least two actual consumers in the reviewed literal JS/TS and CSS inventory. Runtime/device/version compatibility remains independently gated.

## AM06 — Dependency direction

Observed Core Nest module imports (consumer to provider), excluding common/infra and type-only or function-level imports:

```mermaid
flowchart LR
    Authentication --> Accounts
    Relationships["Trainer relationships"] --> Accounts
    Exercises --> Relationships
    Exercises --> Accounts
    Programs["Training programs"] --> Exercises
    Programs --> Relationships
    Programs --> Accounts
    Workouts --> Exercises
    Workouts --> Relationships
    Workouts --> Accounts
    Analytics["Workout analytics"] --> Accounts
```

The other Core modules have no direct #core module import in their reviewed module file. This is a Nest module view, not evidence of all source or runtime edges; transactional outbox helpers and type-only dependencies are not represented. See [resolver and public contract evidence](../audits/architecture-public-contracts-reconciliation-2026-12-02.md) and [source graph baseline](../audits/architecture-source-graph-baseline-2026-11-30.md). App-to-app imports and package-to-app imports remain prohibited.

## AM07 — Data ownership and invariants

The schema responsibility grouping in AM03 is a navigation aid, not an exclusive model-to-module grant. Prisma schema fragments share a single PostgreSQL database, relations cross features, and the API owns writes. Repositories and approved transactional helpers enforce operation ownership, locks and rechecks. Training Programs and Workouts preserve version/assignment and execution boundaries; analytics is a read projection. Notifications use persisted outbox and delivery records. For sensitive operations use the canonical [database strategy](../product-strategy/database-architecture-strategy-v1.md), [privacy strategy](../product-strategy/s03-privacy-data-ownership-v1.md) and feature contracts rather than inferring permission or exclusive ownership from a table name.

## AM08 — Authentication and authorization

AppModule composes the authentication library, trusted origins, session/access lifetimes, global throttler, role and permission guards, request context, and no-store middleware. API authentication owns persisted session/token/MFA lifecycle. Web cookie and mobile bearer paths, isolated admin security context, sensitive step-up and ownership checks must follow the existing policies. See [authentication security gates](../api/auth-security-gates.md) and [authentication module contract](../api/modules/auth.md). Source structure and green static checks do not establish full permission-matrix or MFA rollout acceptance.

## AM09 — Deployment and environment boundaries

The [Compose runbooks](../../infra/docker/README.md), [home-hosted staging](../../infra/docker/home-hosted-staging.md) and [production readiness review](../operations/production-readiness-review.md) are authoritative for deployment. Full-stack configuration declares API and four web containers (historical web/landing service identities are retained; app directories are athlete/website). Production Compose defines API and migration roles, database/SMTP configuration and avatar volume; the home staging overlay includes PostgreSQL, Redis and Mailpit. Native app distribution is separate. A configuration file is not proof of a running environment, real restore, independent worker or horizontal readiness. See [Beta gates](../beta-readiness-gates.md) for NO_GO.

## AM10 — Background processing

AppModule imports ScheduleModule; the Notifications module registers outbox dispatch, email dispatch and retention providers with PostgreSQL-backed repositories. The [SA01 runtime inventory](../audits/architecture-runtime-inventory-2026-11-30.md) records auth token and avatar cleanup and notification scheduling, including process-local and database coordination limits. Use [notification delivery](notification-delivery.md) and [worker strategy](../product-strategy/background-workers-strategy-v1.md) for intended behavior. Do not infer exactly-once external SMTP delivery or replica safety from scheduler configuration. #568/#569/#579/#923 remain open.

## Maintenance and verification

Evidence: source inventory of six apps, six shared packages, eleven Core modules, five audience aggregates, Prisma schema fragments, Compose files, root composition, ADR and current acceptance records. Review maps whenever ownership, public interfaces, workspace exports, schema responsibility, authorization, job coordination or deployment topology materially changes. Keep detailed code and source-derived contracts in existing locations; no new diagram server or code generator is necessary. Re-run documentation checks and applicable graph/contract/runtime checks for the changed scope. This page grants no owner acceptance, production/Beta GO or issue closure.
