# NM08.4 — Trainer–Athlete relationship Prisma naming

Reviewed main [`5fedd727`](https://github.com/sauron9521/gym-platform/commit/5fedd7271dfd3b40bc5206a9973e224669989072) after [NM08.3](nm08-profile-unit-names.md). Implement R5 from [NM08.1](nm08-contract-database-naming-audit.md): logical model/enum and generated client vocabulary only. Preserve physical schema, migration history, business behavior and persisted identifiers.

| Boundary                        | Before                           | After                            |
| ------------------------------- | -------------------------------- | -------------------------------- |
| Prisma model                    | TrainerAthlete                   | TrainerAthleteRelationship       |
| Prisma enum                     | TrainerAthleteStatus             | TrainerAthleteRelationshipStatus |
| Prisma delegate                 | trainerAthlete                   | trainerAthleteRelationship       |
| PostgreSQL table                | trainer_athletes                 | trainer_athletes                 |
| PostgreSQL enum type            | TrainerAthleteStatus             | TrainerAthleteStatus             |
| REST resource                   | /trainer-athletes                | /trainer-athletes                |
| Assignment relation/JSON        | trainerAthlete, trainerAthleteId | trainerAthlete, trainerAthleteId |
| Persisted Outbox aggregate kind | TrainerAthlete                   | TrainerAthlete                   |

The table mapping and new explicit enum mapping retain the existing SQL identifiers. All five enum members, default status, four user relation names, notification and assignment relation fields, physical columns, foreign keys, indexes and raw SQL remain unchanged. In particular trainer_athletes_open_pair_key keeps its original raw PostgreSQL enum casts and partial predicate. Do not replace event literals, retention predicates, API response properties, error codes or public operation identifiers merely to match Prisma vocabulary.

Update generated-type references, delegates, transaction clients and exact mock delegates across relationship, dashboard, notification and integration/HTTP tests. Workouts and training-program assignment tests use the renamed delegate for fixture writes/reads; their existing nested relation payloads and runtime raw SQL are intentionally unchanged. Existing application service/controller names and frontend types remain out of scope. No dependency or workflow changes.

The existing single-use type-only legacy domain allowance for notifications/domain/trainer-notification.policy.ts now matches the renamed enum type. It is the same file, same import source and same scope; no added exception or weakened rule. Regression test rejects the old clause, duplicate, widened, value and moved import. Workspace and feature architecture gates remain enabled.

## Verification

Prisma generate, validate and frozen baseline; schema-to-schema SQL diff is empty. Replay all 24 migrations in a separate temporary PostgreSQL 17 database; actual schema parity returns no difference; seed the exercise library. The open-pair HTTP suite now verifies that a row created through the renamed delegate is readable using original table and physical enum type, then exercises duplicate open-pair rejection, status transition and renewal. Preserve existing outbox aggregate fixtures and notification retention/assignment/workout regression assertions.

Fresh OpenAPI and generated API client regeneration returned zero diff. API/E2E typecheck, lint (zero errors/warnings), 2,095 API unit tests, 129 architecture tests, 12 contract tests, feature/workspace architecture gates, and 213 affected HTTP/database integration tests across 13 files passed. Documentation checks passed. PostgreSQL tests emitted a pg concurrent client.query deprecation warning; no test failure. The temporary database container was removed. Git hooks remain mandatory before merge. Local verification does not establish production deployment, rolling two-version acceptance or full native/browser E2E.

Next NM08.5: reconcile audited naming findings R1–R11 and DN01–DN18 with merged evidence; retain stable physical and wire identifiers and separate API03/LF02/NM11 decisions. No issue closure or release approval implied.
