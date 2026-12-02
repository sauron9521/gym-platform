# Naming registry, glossary and exceptions

The identifier table records the names at inventory time and their approved targets. The status column tracks implementation progress. Initial inventory is pinned in the [roadmap](migration-roadmap.md). Update each entry with issue, risk, dependency, implementation SHA and acceptance evidence as work proceeds.

## Approved identifiers

| ID    | Inventory name        | Target                                              | Stage     | Status                                               |
| ----- | --------------------- | --------------------------------------------------- | --------- | ---------------------------------------------------- |
| NR001 | gym-platform          | ovranto (repository/root workspace)                 | NM04/NM10 | Migrated; scoped acceptance; residual risks retained |
| NR002 | @gym/*                | @ovranto/*                                          | NM04      | Migrated                                             |
| NR003 | apps/web              | apps/athlete                                        | NM03      | Migrated                                             |
| NR004 | apps/landing          | apps/website                                        | NM03      | Migrated                                             |
| NR005 | core/auth             | core/authentication                                 | NM05.1    | Migrated                                             |
| NR006 | core/users            | core/accounts                                       | NM05.2    | Migrated                                             |
| NR007 | core/trainer-athletes | core/trainer-athlete-relationships                  | NM05.3    | Migrated                                             |
| NR008 | Gym API               | OVRANTO API                                         | NM02      | Migrated                                             |
| NR009 | GYM_API_INTERNAL_URL  | OVRANTO_API_INTERNAL_URL                            | NM09      | Dual-name compatibility; retirement pending          |
| NR010 | apps/api/src/api      | apps/api/src/interfaces                             | NM05.0    | Migrated                                             |
| NR011 | #src/*                | `#core/*`, `#interfaces/*`, `#common/*`, `#infra/*` | NM05/NM06 | Accepted on reviewed main                            |
| NR012 | @/*                   | FSD layer aliases                                   | NM03/NM07 | Athlete/Website retired in #1142; others active      |

NR005–NR007 and NR010 are reconciled in the [NM05 backend acceptance record](nm05-backend-acceptance.md). NR011 is accepted on main f073833f after NM06.7. See the [NM06.8 acceptance record](nm06-backend-acceptance.md) for verified evidence and remaining risk-based internal naming work.

NM08: the [initial REST/OpenAPI/Prisma naming audit](nm08-contract-database-naming-audit.md) and [scoped final acceptance](nm08-final-acceptance.md) reconcile eleven dispositions against reviewed main 0bf335a6. NM08.2–NM08.4 are merged; logical Profile heightCm/weightKg and TrainerAthleteRelationship/TrainerAthleteRelationshipStatus are implemented, all physical identifiers and existing wire contracts preserved. Final scoped acceptance merged in #1147. API03, LF02 and NM11 remain separate.

NM09: [infrastructure naming audit and compatibility sequence](nm09-infrastructure-naming-audit.md) records R1–R15 and IN01–IN20; NR009 dual-name resolution and source producers are implemented in [NM09.2–NM09.3](nm09-api-origin-compatibility.md), merged in #1149; retirement requires adjacent-artifact and operator compatibility evidence. [NM09.4–NM09.5](nm09-build-tooling-image-names.md) updates standalone flags, internal fixture keys and mutable image tags, merged in #1150; legacy build aliases remain readable. [NM09.6 operational continuity](nm09-operational-continuity.md) and [NM09.7 scoped acceptance](nm09-final-acceptance.md) reconcile IN01–IN20 and R1–R15, merged in #1151. Existing Compose project, volume, release artifact, metric, systemd and persisted resource identities remain protected; no active infrastructure cutover authorized.

NM10: [repository rename readiness](nm10-repository-rename-readiness.md) records exact repository ID, ruleset and trust-boundary findings RR01–RR12. [NM10.2a](nm10-repository-identity.md) pins the immutable numeric repository ID, exact names and artifact namespace; legacy release execution remains gated. [NM10.2b](nm10-full-stack-artifact-era.md) separates current repository metadata from original signer and full-stack digest identity; candidate pair binding does not authorize cross-era activation. [NM10.2c](nm10-full-stack-digest-recovery.md) shares exact digest-set and forward-pair checks across render-only Compose and advisory recovery, preserving legacy-only executable gates. [NM10.2d.1](nm10-api-digest-identity.md) shares API-only digest identity and strengthens historical host receipt checks without enabling canonical execution. [NM10.2d.2](nm10-api-signed-artifact-era.md) shares the attestation verifier and adds isolated API v1 signed-manifest/OCI verification without a live canonical execution path. [NM10.2e](nm10-project-identity.md) resolves current repository metadata by stable ID and matches Project links and Issue items by Node ID; no live Project mutation. [NM10.4–NM10.5f cutover evidence](nm10-cutover-inventory.md) records the separately approved rename, canonical API-only and full-stack publication, and successful isolated cross-era runtime rollback. NR001 repository rename is executed; [NM10.6 scoped reconciliation](nm10-cutover-inventory.md) records verified workstation evidence, owner-deferred second copy and remaining integration limitations. Production and active resource changes require independent owner GO.

## Business glossary

| English                      | Ukrainian                  | Meaning                                  |
| ---------------------------- | -------------------------- | ---------------------------------------- |
| Account                      | Обліковий запис            | Identity and account lifecycle           |
| User                         | Користувач                 | Person using the system                  |
| Profile                      | Профіль                    | User representation and personal details |
| Athlete                      | Спортсмен                  | Training participant                     |
| Trainer                      | Тренер                     | Training professional                    |
| Trainer–Athlete Relationship | Відносини тренер–спортсмен | Formal relationship between accounts     |
| Exercise                     | Вправа                     | Exercise definition                      |
| Workout                      | Тренування                 | Concrete training session                |
| Training Program             | Програма тренувань         | Structured training plan                 |
| Program Version              | Версія програми            | Particular version                       |
| Program Assignment           | Призначення програми       | Assignment to athlete                    |
| Set                          | Підхід                     | Series of exercise repetitions           |
| Rep                          | Повторення                 | Single repetition                        |
| Rest Interval                | Інтервал відпочинку        | Rest between sets                        |
| Personal Record              | Персональний рекорд        | Best result under defined criteria       |
| Body Measurement             | Вимірювання тіла           | Recorded physical parameter              |
| Capability                   | Можливість                 | Account functionality                    |
| Permission                   | Дозвіл                     | Authorization for action                 |
| Entitlement                  | Право на функціональність  | Granted feature access                   |
| Subscription                 | Підписка                   | Subscription lifecycle                   |
| Notification                 | Сповіщення                 | User information message                 |
| Session                      | Сесія                      | Authenticated access context             |

Prefer Trainer over Coach, Athlete over Client in the coaching context, distinguish Workout from Training Program, Authentication from Authorization, body weight from exercise weight; preserve technical API Client and session terminology. Future vocabulary candidates subscriptions, billing, entitlements, integrations, feature-flags, data-exports, client-releases, ai-coaching do not approve module creation.

The [NM12 final scoped acceptance](nm12-final-acceptance.md) reconciles the current registry and NA01–NA15; owner merge and independent live gates remain required.

## Exceptions and deferred decisions

| Identifier                                                                                            | Category      | Treatment                                                   |
| ----------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------- |
| /auth, /users, /trainer-athletes and all existing REST routes                                         | Compatibility | Retain wire contracts                                       |
| User, Profile                                                                                         | Permanent     | Distinct domain terms                                       |
| TrainerAthlete (Outbox kind), TrainerAthleteStatus (physical enum), trainer_athletes (physical table) | Compatibility | Logical model/enum renamed; persisted names retained        |
| DATABASE_URL, NODE_ENV, framework variables                                                           | Framework     | Preserve tool contracts                                     |
| page.tsx, layout.tsx, _layout.tsx                                                                     | Framework     | Preserve routing conventions                                |
| Gym Platform historical records and pinned evidence                                                   | Historical    | Preserve accurate history                                   |
| Applied Prisma migrations                                                                             | Historical    | Never rewrite                                               |
| @/_                                                                                                   | Temporary     | Remove only after resolution audit and migration acceptance |
| #mail/*                                                                                               | Candidate     | Review ownership before adding                              |
| Mobile slug/scheme, bundle/application IDs, DNS, database/Redis/volumes, secrets                      | External      | Separate GO and migration assessment                        |

NR012: the [NM07 client acceptance](nm07-client-acceptance.md) records the baseline. The [Athlete and Website retirement review](nr012-web-alias-retirement.md) removes their unused TypeScript/Vitest catch-all mappings and extends the required graph gate to reject retired original specifiers. Trainer, Admin and Mobile retain active root aliases until their own bounded migration; global NR012 remains partial.

Temporary exceptions require a review condition and linked owning issue; do not treat a temporary alias as permanent permission to bypass a boundary.

NM06.1 replaces the Authentication `mailers`, `providers`, `services`, `stores` and Shared Authentication `controllers` wildcard barrels with explicit named exports. Production and ordinary test consumers use direct imports; the Shared controller registry keeps its historical identity assertion. These five files remain temporary inventory-preservation entries, not new public APIs. The strict migration source inventory requires their physical presence; retire them only through a separately reviewed, exact historical retirement record and negative inventory tests under [#920](https://github.com/sauron9521/gym-platform/issues/920) and [#354](https://github.com/sauron9521/gym-platform/issues/354). Keep the existing inventory and its NO-GO cutover gate unchanged in NM06.1. The separate infrastructure database entrypoint remains for a later scoped review.

NM06.2 retires precisely those five re-export-only files after [#1113](https://github.com/sauron9521/gym-platform/pull/1113). The original 302 source and 48 test entries and all historical relocation keys remain intact. The existing migration readiness script checks both old and relocated paths are absent, all ten concrete replacement files exist, and every other inventory file remains mandatory. Its report distinguishes 297 current historical source paths from five retired entries and remains production NO-GO. The separate infrastructure database barrel is not retired by this slice.

NM06.3 retains `src/infra/database/index.ts` as a narrow infrastructure entrypoint, not a Core application `public-api.ts` or a layer-wide barrel. At main `2434d939`, 57 source/test files under `src` and 66 files under `test` consume this path. The only existing exports are `PrismaService` (database provider) and `PrismaModule` (DI composition); both remain explicit named exports with unchanged identity. Internal database code uses direct relative imports; the timed adapter and generated Prisma client are not re-exported. Keep the historical inventory path and existing dependency restrictions (including the interface and pure-domain bans). This is a scoped infrastructure exception to PA02, not permission for additional backend index files. Review its path again when completing alias migration NR011 or changing database ownership; no mass import rewrite or new port is required for this slice. Tracking: [#354](https://github.com/sauron9521/gym-platform/issues/354), [#920](https://github.com/sauron9521/gym-platform/issues/920).

NM06.4 adopts the existing `#infra/*` alias for all API source/test imports previously using `#src/infra/*`, without changing their destination or the database infrastructure entrypoint. Baseline on main `7722cf6e`: 249 legacy alias specifiers in tracked API TypeScript source/test files (104 common, 81 core, 62 infra, two app.module). Keep one intentional old infra specifier in the database entrypoint identity regression test until the final compatibility alias removal. The existing TypeScript paths, native Node imports, Vitest resolvers and AST/shadow normalization already support both forms; no new alias or config change is needed. Relative imports, `#prisma/*`, guard fixtures, the two exact legacy inward-policy exceptions and all other `#src/*` imports remain outside this slice. Continue NR011 by layer, then review the root AppModule references, remaining legacy exceptions and compatibility resolver removal separately.

NM06.5 migrates all 104 `#src/common/*` source/test specifiers in 58 API files to the existing `#common/*` alias. The two exact static-import allowances in `notifications/domain/admin-notification.policy.ts` move to the same canonical specifiers without changing permitted symbols, file ownership, or single-use behavior. Regression tests reject old spellings, duplicate/widened clauses, re-exports, dynamic imports and use from other domain files. The underlying authorization/configuration boundary remains tracked by ADR-007, #563 and #920; this is not a new domain dependency or a resolution of that debt. No resolver configuration, runtime behavior, or external contract changes. NR011 remaining: 81 core specifiers, two root AppModule references and one intentional database compatibility test. Next: bounded `#core/*` adoption, then root and compatibility cleanup.

NM06.6 migrates all 81 `#src/core/*` source/test specifiers to `#core/*`, keeping the same public contracts, module composition and test-only select imports. Current API handbook examples follow the canonical alias; historical audit evidence is unchanged. Existing guard fixtures retain legacy spellings until compatibility removal, and the dependency checker normalizes both spellings. No new access to private implementation, no DI/HTTP/Prisma changes and no resolver configuration changes. NR011 remaining: two root AppModule references and one intentional database compatibility test. Next: resolve those references and retire the legacy resolver only after auditing all resolver and tooling consumers.

NM06.7 completes the 249-specifier NR011 inventory: the two root AppModule consumers use relative ESM imports and the temporary database alias identity assertion is removed, while the exact two-export and direct-token identity assertions remain. Remove `#src/*` from package imports, TypeScript paths, both Vitest configs and the shared AST/shadow alias map. Reuse `architecture:check` for an AST-based retired-alias rejection across handwritten API src/test/prisma/scripts code; generated Prisma implementation and non-import strings/comments are excluded. Migrate existing guard fixtures to canonical aliases, retain deliberate negative old-spelling fixtures. The scoped database entrypoint remains intentionally explicit at `#infra/database/index` (NM06.3); there is no new Core API or provider boundary. Historical inventories and audit evidence remain unchanged; NR011 acceptance is subject to required CI and owner merge. No change to HTTP, Prisma, deployment or production cutover readiness.
