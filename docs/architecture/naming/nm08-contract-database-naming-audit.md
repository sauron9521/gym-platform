# NM08.1 — REST, OpenAPI, Prisma and PostgreSQL naming audit

Reviewed [main `0f23f15a`](https://github.com/sauron9521/gym-platform/commit/0f23f15a4833312355ea025ad791c29131acdcca), 2026-12-01, after #1142. Read-only inventory against [N06/DN01–DN18](README.md), [API01–API03](../../product-strategy/api-design-contract-management-strategy-v1.md), [DB01–DB10](../../product-strategy/database-architecture-strategy-v1.md) and QA05. No owner authorization for breaking wire changes, physical schema changes, applied migration edits or persisted identifier changes is implied.

## Canonical contract inventory

Canonical OpenAPI 3.0.0, title OVRANTO API, metadata version 1.0.0 (not evidence of deployed URI major versioning). Nest Swagger/Zod is the authority; generated client is derived. The current operationIdFactory uses controller_method, so class or method renames can break generated consumers even if HTTP paths are unchanged.

| Evidence                                                                           |            Count |
| ---------------------------------------------------------------------------------- | ---------------: |
| Paths                                                                              |               95 |
| Operations                                                                         |              117 |
| GET / POST / PATCH / DELETE                                                        | 46 / 45 / 17 / 9 |
| Missing / duplicate operationIds                                                   |            0 / 0 |
| Non-kebab-case literal path segments                                               |                0 |
| Path/query parameter records                                                       |              142 |
| Non-camelCase path/query parameter records                                         |                0 |
| Inline schema property records                                                     |            2,427 |
| Non-camelCase property records                                                     |                0 |
| Enum declarations in OpenAPI schema nodes (including repeated inline declarations) |              331 |
| Declared request bodies without content schema                                     |                0 |
| HTTP 204 responses                                                                 |               10 |
| Non-204 success responses without content schema                                   |               15 |

Property counts recursively traverse OpenAPI properties objects; this is not runtime payload coverage. Headers are deliberately excluded from the camelCase rule (e.g. Idempotency-Key and x-inbox-owner). Explicit action routes such as publish, assign, start, complete, cancel and revoke are permitted API01 domain commands, not REST naming violations. Keep /auth, /users, /trainer-athletes and existing route/parameter/operationId spellings stable. Existing tag and controller vocabulary is not grounds for a wire or operationId rename. URI /v1 adoption follows approved API03 before public Beta with a separate compatibility assessment (#287/#1000), not this audit.

### Response completeness findings

Source return statements and service behavior classify all 15 undocumented non-204 success responses. Two intentional void responses are not JSON defects; one binary response needs the actual media type/stream metadata. The other twelve return JSON but currently have no content schema.

| Group                | Exact operation and status                                                                                                  | Disposition                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Health (2)           | GET /health/live 200; GET /health/ready 200                                                                                 | Describe current status payload; keep probes version-neutral.                                                 |
| Account (3)          | PATCH /users/me 200; POST /users/me/avatar 200; DELETE /users/me/avatar 200                                                 | Describe actual account projection and avatarUrl results, preserve privacy and nullability.                   |
| Session (1)          | GET /auth/sessions 200                                                                                                      | Describe actual session list and safe metadata; no credential/session secret exposure.                        |
| Authentication (2)   | POST /auth/password-reset/reset 200; POST /auth/email/verify 200                                                            | Describe current mfaRequired / email verification results; preserve auth/cookie/token semantics.              |
| Body measurement (4) | POST /body-measurements 201; GET /body-measurements 200; GET /body-measurements/{id} 200; PATCH /body-measurements/{id} 200 | Describe actual measurement and paginated results; verify units, decimal conversion and nullability.          |
| Binary (1)           | GET /avatars/{key} 200                                                                                                      | StreamableFile; document actual content type, not a fabricated JSON object.                                   |
| Void (2)             | POST /auth/email/verification 202; POST /auth/password-reset/forgot 202                                                     | Intentional Promise<void>; document accepted response/no body, preserve status and anti-enumeration behavior. |

These findings are API02 OC01/02 and QA05 CT02 work under #287/#371, not a requirement to change behavior or convert void endpoints to 204. Use existing response schemas, explicit Swagger metadata, actual controller/service and provider E2E evidence. Generated types can change when correcting documentation; inspect every affected consumer and retain runtime HTTP behavior.

## Prisma and PostgreSQL inventory

Thirteen tracked schema files, 24 migration SQL files. Read current model/enum/field declarations and generate schema-derived SQL with the installed Prisma CLI using --from-empty --to-schema (output only, never apply). This is the intended schema, not introspection of a running production database.

| Evidence                                                                         |           Count |
| -------------------------------------------------------------------------------- | --------------: |
| Prisma models / enums                                                            |         40 / 23 |
| Model fields (scalar including enum / relation)                                  | 455 (335 / 120) |
| Owning relations with fields / references                                        |              60 |
| Logical fields outside camelCase                                                 |               0 |
| Physical tables explicitly mapped to snake_case                                  |              40 |
| Scalar field names differing from mapped column                                  |             231 |
| Non-snake-case physical columns                                                  |               1 |
| Physical enum types retaining PascalCase                                         |              23 |
| Non-uppercase enum members                                                       |               0 |
| Schema-derived indexes (ordinary / unique)                                       |    91 (65 / 26) |
| Schema-derived PK / FK constraints                                               |         40 / 60 |
| Schema-derived index / PK / FK names outside conventional suffixes or snake_case |               0 |
| Longest index / PK-or-FK identifier (bytes)                                      |         63 / 52 |
| Partial unique indexes                                                           |               4 |
| Named CHECK declarations in migration history                                    |              17 |

The generated SQL excludes manual CHECK constraints not represented by Prisma. The historical CHECK count is not a claim about current live constraints. In particular body_measurements_at_least_one_metric lacks the conventional _check suffix and is pinned in the frozen baseline verification. Preserve it. The four partial unique indexes are trainer_applications_one_pending_per_user_key, trainer_athletes_open_pair_key, training_program_versions_one_draft_key and training_program_assignments_one_active_version_key. They encode real invariants and are not cosmetic rename targets.

Physical exercises."exerciseType" is the only non-snake-case column; it is a historical quoted identifier from the initial migration. A field @map("exercise_type") alone would change physical schema, not fix an internal name. All 23 existing enum type names are persisted PascalCase; retain their physical spellings, enum values and raw predicates. Existing TrainerAthleteStatus literal cast in trainer_athletes_open_pair_key is especially important. DN06 applies to new objects; use snake_case physical mappings for new enum types, not a mass rewrite of old types. No live database introspection performed.

## Candidate registry and disposition

| ID       | Finding                                                                                           | Risk and next action                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NM08-R1  | All 117 operationIds unique; derived from controller/method names.                                | Medium regression risk. Preserve them. Before any controller/method naming refactor pin explicit stable operationIds or equivalent tested preservation; API02 OC03, #287/#371.                                                                                                                                                                                                                                                                                                                                                                                                         |
| NM08-R2  | Twelve JSON responses, one binary response and two void responses lack schema/content detail.     | Medium contract quality. Bounded metadata-only follow-ups: account/session/auth/health first, body measurements/avatar separately. Review generated types and actual HTTP tests. #287/#371.                                                                                                                                                                                                                                                                                                                                                                                            |
| NM08-R3  | Legacy /auth, /users, /trainer-athletes, unversioned product routes.                              | High compatibility risk. Preserve resource routes, parameter names and operationIds. API03 versioning assessment with real consumers, release lifecycle, cookies, cache, guards and neutral probes; separate owner GO, #1000/#287.                                                                                                                                                                                                                                                                                                                                                     |
| NM08-R4  | Profile.height / weight lack explicit units.                                                      | Low physical risk but medium generated-client risk. Existing UI labels prove cm/kg; candidate logical heightCm / weightKg with @map("height") / @map("weight"). Preserve HTTP height/weight in DTOs and mapping. Separate bounded rename only after consumer inventory and tests.                                                                                                                                                                                                                                                                                                      |
| NM08-R5  | TrainerAthlete / TrainerAthleteStatus differ from current relationship vocabulary.                | Medium internal contract risk. Candidate logical TrainerAthleteRelationship / TrainerAthleteRelationshipStatus with existing table @@map("trainer_athletes") and enum @@map("TrainerAthleteStatus"). Preserve relation names initially, enum values, FK/index names, raw SQL and REST types. At least 27 handwritten non-test src files contain trainerAthlete; eight production raw table references were observed across exercise, notification, program and workout repositories. Audit generated imports/delegates, tests, seeds and projections before implementation. #919/#920. |
| NM08-R6  | Physical exercises."exerciseType", 23 PascalCase enum types, legacy CHECK name.                   | High physical compatibility risk, no demonstrated product benefit. Retain as historical exceptions; separate owner GO and Expand & Contract only if future evidence justifies changing them.                                                                                                                                                                                                                                                                                                                                                                                           |
| NM08-R7  | Timestamp and boolean naming variations.                                                          | Preserve OutboxEvent.leaseUntil, NotificationDelivery.leaseUntil (deadline semantics), Profile.birthday (calendar date); do not force At. Boolean fields revoked, confirmed, emailVerified, autoRestTimer, enabled, quietHoursEnabled, isArchived, isActive are understandable predicates/settings. No cosmetic rename or persisted value rewrite.                                                                                                                                                                                                                                     |
| NM08-R8  | Planned/actual/target/snapshot and unit vocabulary.                                               | Existing WorkoutSet and TrainingProgramSet plannedReps/plannedWeightKg/plannedDurationSeconds/plannedDistanceMeters and WorkoutSet actual counterparts already distinguish values; restSeconds and restDurationSeconds describe different scopes. BodyMeasurement has explicit Kg/Cm/Pct. Continue risk-based mapper/schema review; no blanket rename or conversion.                                                                                                                                                                                                                   |
| NM08-R9  | Index/constraint naming and generated-vs-manual schema coverage.                                  | Preserve existing names and partial predicates, 24 migration files and manual CHECKs. New objects follow conventional suffix/length policy. Actual PostgreSQL parity, replay and cross-release compatibility remain required separately.                                                                                                                                                                                                                                                                                                                                               |
| NM08-R10 | Drift generation exists, no active oasdiff workflow/script found in inspected tracked CI/tooling. | Medium forward compatibility gap. Use approved #711 LF02 report-only pilot with exact baseline and compatible/breaking fixtures before enforcement; existing CI drift remains mandatory. No dependency installation here.                                                                                                                                                                                                                                                                                                                                                              |
| NM08-R11 | Persisted enums, event/error/notification/permission keys and external identifiers.               | High compatibility risk. Keep stable; inventory through owning registries and NM11, not a naming-wide replacement. No global compliance claim for all persisted keys.                                                                                                                                                                                                                                                                                                                                                                                                                  |

### Offline schema-to-schema rename probes

Two independent disposable copies of the schema directory were created outside the worktree, validated by Prisma migrate diff --from-schema prisma/schemas --to-schema <copy> --exit-code --script. Both returned exit 0 and "-- This is an empty migration." No database connection or migration execution occurred; temporary copies removed.

| Probe | Logical change                                                                                       | Physical preservation                                                                               | SQL diff |
| ----- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------- |
| R4    | Profile.height → heightCm; weight → weightKg                                                         | Explicit original column mappings                                                                   | Empty    |
| R5    | TrainerAthlete → TrainerAthleteRelationship; TrainerAthleteStatus → TrainerAthleteRelationshipStatus | Existing table map, explicit original enum map, unchanged relations and raw partial-index predicate | Empty    |

This proves only schema-derived SQL parity for those candidates with the installed Prisma version. It does not prove generated client compatibility, consumer typecheck, migration-history replay or runtime behavior; the proposed names were not committed. No automatic migration creation.

## DN acceptance and next sequence

| Rules     | Disposition                                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| DN01–DN05 | Verified structural inventory; stable future operationIds require review.                                                                     |
| DN06–DN09 | Tables, fields, mapped relations and generated index/constraint conventions verified; legacy enum/column/CHECK names intentionally preserved. |
| DN10–DN12 | Scoped semantic review; R4/R7/R8 recorded, no arbitrary rename.                                                                               |
| DN13–DN15 | Existing persisted identifiers/migrations preserved; compatibility policy remains mandatory.                                                  |
| DN16      | Schema validation, SQL generation and offline rename probes; contract drift and baseline verification; actual migrated DB parity independent. |
| DN17–DN18 | No breaking changes or destructive cosmetic migration authorized.                                                                             |

Recommended bounded sequence: NM08.2 response metadata and stable operationId compatibility review (R1/R2); NM08.3 Profile unit logical rename pilot (R4); NM08.4 TrainerAthlete model/enum logical rename feasibility and generated consumer inventory (R5); NM08.5 scoped final acceptance with contract and DB parity evidence. LF02 is coordinated under #711 and API03 under #287/#1000, not implicitly complete or mandatory blockers for read-only review. R3/R6/R11 need separate compatibility authorization; R7–R9 preserved/risk-based. Keep existing #287/#371/#711/#354/#380/#919/#920/#918/#1000 open; #909 already closed. No duplicate issues or owner merge. NR012 remaining clients, infrastructure and release/Beta gates remain independent.

## Verification and reproducibility

Reviewed OpenAPI blob 502a97f9b8b29dd357c4158d30615eb7980f2d64; generated schema blob e07cb948185e28bd30a9d9e49106c63cf5e5fec0. Read-only schema declaration and OpenAPI JSON inventory, pinned migration SQL and controller/source inspection; Prisma 7.10.1. Frozen install and generate, schema validate, frozen baseline check and 12 API migration/production Docker contract tests passed. Fresh OpenAPI and API client regeneration passed with zero tracked diff after supplying valid isolated test environment values; the initial two attempts failed configuration validation (missing required values, then invalid issuer URL). No credentials or environment changes were committed. No real DB migration, application runtime E2E or live catalog query was executed for this documentation-only review. Existing CI's actual migrated DB schema diff remains independent.

```bash
pnpm --filter @ovranto/api db:generate
pnpm --filter @ovranto/api db:validate
pnpm --filter @ovranto/api db:baseline:check
pnpm --filter @ovranto/api exec prisma migrate diff --from-empty --to-schema prisma/schemas --config prisma7.config.ts --script
pnpm --filter @ovranto/api test:contracts
pnpm api:contract:check
```

Run contract generation with valid isolated test configuration; never use production credentials. The from-empty command above prints SQL only. A physical or logical schema implementation PR must additionally run generated-client typechecks, relevant provider/consumer tests, contract drift and isolated migrated DB schema parity, review actual SQL, and preserve immutable migration history.
