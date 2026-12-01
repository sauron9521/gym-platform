# NM08.5 — Scoped REST, OpenAPI and database naming acceptance

Reviewed main [`0bf335a6`](https://github.com/sauron9521/gym-platform/commit/0bf335a696cbc9b0459c01daf90feefee1567426), 2026-12-01. Compare the complete NM08 delta against [`0f23f15a`](https://github.com/sauron9521/gym-platform/commit/0f23f15a4833312355ea025ad791c29131acdcca). This record is scoped technical acceptance evidence, pending owner merge, not a global architecture, API versioning, database deployment or Beta approval.

## Merged implementation evidence

All four PRs are merged; both required workflow runs completed successfully on their exact PR heads.

| Slice                                  | PR / merge SHA                                                           | CI                                                                            | Web / Integration E2E                                                         |
| -------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| NM08.1 inventory                       | [#1143](https://github.com/sauron9521/gym-platform/pull/1143) / 86d26cfb | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46621836670) | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46621836631) |
| NM08.2 response metadata               | [#1144](https://github.com/sauron9521/gym-platform/pull/1144) / 680865bc | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46624753361) | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46624753129) |
| NM08.3 profile logical fields          | [#1145](https://github.com/sauron9521/gym-platform/pull/1145) / 5fedd727 | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46626586827) | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46626586895) |
| NM08.4 relationship logical model/enum | [#1146](https://github.com/sauron9521/gym-platform/pull/1146) / 0bf335a6 | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46628513036) | [Passed](https://github.com/sauron9521/gym-platform/actions/runs/46628512971) |

Latest CI job evidence: quality workspaces, tooling contracts including enforced client boundaries, API Docker including one-shot migration image build, both API PostgreSQL E2E shards, migrated test database parity and generated contract check (first shard), API critical coverage and aggregate quality passed. All four real API/Web integration shards and their aggregate passed. Unaffected jobs including mobile native and fixture browser suites were skipped in #1146; do not equate a successful workflow with every job having run. Independent main push workflows were not retrieved.

## Fresh aggregate inventory

| Metric                                               |    NM08.1 |       Reviewed main |
| ---------------------------------------------------- | --------: | ------------------: |
| REST paths / operations                              |  95 / 117 |            95 / 117 |
| Missing or duplicate operationIds                    |         0 |                   0 |
| Path/query parameter records                         |       142 |                 142 |
| Inline schema property records                       |      2427 |                2510 |
| Inline enum declarations                             |       331 |                 335 |
| Non-camelCase parameter/property records             |         0 |                   0 |
| Non-kebab-case literal path segments                 |         0 |                   0 |
| Declared requests missing content schema             |         0 |                   0 |
| Non-204 success responses without content schema     |        15 |  2 intentional void |
| Undocumented body-bearing success responses          |        13 |                   0 |
| Prisma models / enums                                |   40 / 23 |             40 / 23 |
| Scalar / relation fields                             | 335 / 120 |           335 / 120 |
| Owning relations                                     |        60 |                  60 |
| Scalar names differing from physical columns         |       231 |                 233 |
| Non-camelCase logical fields / non-PascalCase models |     0 / 0 |               0 / 0 |
| Non-uppercase enum members                           |         0 |                   0 |
| Migration SQL files                                  |        24 | 24 (identical tree) |

Recursively counted JSON schema properties and enum declarations include repeated inline definitions, not runtime coverage. Exact semantic comparison of the original and current OpenAPI JSON preserves all 95 paths, 117 operation IDs, methods, status sets, request bodies, parameters, security and all non-response metadata. Only 15 response objects differ, all formerly lacking content. Twelve JSON and one binary response now declare content; two intentional 202 responses explicitly describe no body. Ten existing 204 responses remain contentless. No changes to OpenAPI or generated API client after NM08.2. Current OpenAPI blob `6baf96aade0b92648a50a64f9267a405112133d1`; generated client blob `8a545e6c58b749efd736ff5a41f9fc4ab936a811`.

Schema-to-schema diff between the initial and final complete Prisma directories produced an empty migration (exit 0). Five changed schema files contain only the two logical Profile field mappings and the relationship model/enum type mappings and corresponding relation target updates. Migration tree `c7cf029c93a46d8e2d59a8efceb5b18515180f3b` is byte-identical to the initial baseline. Workflow files and lockfile also unchanged.

## Actual migrated test database

Fresh disposable PostgreSQL 17, unique test database and loopback port; all 24 existing migrations applied; actual database-to-schema Prisma diff: no difference. Catalog queries against information_schema, pg_constraint, pg_index, pg_type and pg_enum after replay independently confirmed the following (exclude Prisma migration metadata table and its indexes).

| Evidence                                  | Actual test database |
| ----------------------------------------- | -------------------: |
| Application tables / columns / enum types |        40 / 335 / 23 |
| PK / FK / CHECK constraints               |         40 / 60 / 17 |
| Non-PK unique / ordinary indexes          |              26 / 65 |
| PK indexes (separate from previous row)   |                   40 |
| Partial unique indexes                    |                    4 |
| Legacy non-snake-case physical columns    |                    1 |

The actual CHECK inventory confirms the historical 17 declarations, including body_measurements_at_least_one_metric without the conventional suffix. The four existing partial predicates retain trainer_applications_one_pending_per_user_key, trainer_athletes_open_pair_key, training_program_versions_one_draft_key and training_program_assignments_one_active_version_key; the relationship predicate still casts to the original quoted TrainerAthleteStatus type. All five physical enum values preserved. Profile height is nullable integer, weight nullable numeric(5,2); exercises.exerciseType remains the only legacy non-snake-case physical column. Schema-derived index/PK/FK names meet conventional suffixes and snake_case, maximum index 63 bytes, PK/FK 52 bytes. Physical PascalCase enum names remain historical exceptions. These findings describe the disposable migrated database, not a live staging/production catalog.

## DN01–DN18 scoped dispositions

| Rule | Disposition and evidence                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| DN01 | Verified literal REST segment spelling; legacy routes and domain commands retained.                                                        |
| DN02 | Verified 142 parameter and 2510 property records; header spellings excluded.                                                               |
| DN03 | Verified exact 117 operation IDs against baseline; future controller/handler changes require stable ID review.                             |
| DN04 | Verified 40 PascalCase models; logical relationship rename delivered.                                                                      |
| DN05 | Verified 455 camelCase logical fields; Profile unit names delivered.                                                                       |
| DN06 | Existing 40 snake_case tables, historical exerciseType and 23 PascalCase physical enum names preserved; rule for new objects remains.      |
| DN07 | Verified logical/physical mapping with empty aggregate SQL diff, 233 differing scalar mappings, explicit relationship enum map.            |
| DN08 | Verified 60 owning relations and matching FK catalog count; relation fields and names unchanged.                                           |
| DN09 | Verified index/PK/FK conventions, replay and catalog including four partial predicates and 17 CHECKs; historical CHECK exception retained. |
| DN10 | Scoped Profile cm/kg rename and numeric response tests; other units reviewed in NM08.1, no claim of exhaustive semantic audit.             |
| DN11 | Scoped time/boolean review; retain deadline/calendar-date/predicate semantics, ongoing risk-based review.                                  |
| DN12 | Scoped planned/actual/target/snapshot review; existing explicit workout/program names retained, no blanket refactor.                       |
| DN13 | Scoped changed identifiers preserved (physical names, enum values, API IDs, Outbox kind); broader persisted/external registry review NM11. |
| DN14 | Verified identical 24-migration tree and actual replay.                                                                                    |
| DN15 | Scoped compatibility via exact contract diff, physical parity and provider tests; rolling mixed-version release acceptance separate.       |
| DN16 | Verified fresh generated OpenAPI/client drift, Prisma schema diff and actual replay parity, required CI evidence.                          |
| DN17 | No breaking wire or physical rename authorized/implemented; separate GO remains mandatory.                                                 |
| DN18 | Empty aggregate SQL diff, no destructive cosmetic migration.                                                                               |

## R1–R11 reconciliation and ownership

| Finding | Disposition                                                                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1      | Stable IDs preserved; existing StableHttpOperation behavior remains. Future rename guard/compatibility review under #287/#371.                      |
| R2      | Implemented in NM08.2, all fifteen dispositions verified; two intentional void responses are not defects.                                           |
| R3      | Preserve existing wire routes; separate API03 compatibility assessment and owner GO (#287/#1000).                                                   |
| R4      | Implemented NM08.3: heightCm/weightKg mapped to legacy columns and HTTP keys.                                                                       |
| R5      | Implemented NM08.4: relationship model, enum and delegate; existing physical names, relation field/transport identifiers and outbox kind preserved. |
| R6      | Documented physical exceptions; no cosmetic migration, separate GO if justified by future evidence.                                                 |
| R7      | Retained deadline/date/boolean semantics, risk-based review.                                                                                        |
| R8      | Retained existing planned/actual and unit semantics; future bounded semantic review.                                                                |
| R9      | Actual replay, diff and catalog verified; preserve constraints and history; rolling acceptance independent.                                         |
| R10     | No active oasdiff integration in tracked package/lockfile/CI/scripts; LF02 report-only pilot remains #711, not implicitly completed.                |
| R11     | Scoped changed identifiers stable; broader external/persisted identifier inventory under NM11 and owning registries.                                |

Verified #287, #371, #711, #1000, #919, #920, #354, #380 and #918 remain open; no closure or new duplicate issue. The existing single-use Notifications domain import allowance follows the renamed enum type without increasing its scope; its negative tests and remaining boundary debt are independent. The current acceptance does not close the narrow-contract work.

## Final verification and handoff

Fresh offline frozen install, Prisma generate/validate/frozen baseline, contract regeneration (zero tracked diff), API/E2E typecheck, 12 migration/Docker contract tests, 129 architecture tests, feature convention/dependency gates, workspace graph and all ten client resolution profiles passed. Client profiles retain exactly 46 unique peer records across applications, zero errors in both resolution variants. Fresh replay and exercise seed passed. Fresh representative HTTP/database tests passed 98/98 across six files on the clean database; they verify both logical renames, original physical column and enum names, open-pair uniqueness, API contract metadata, auth/privacy and notification event compatibility. The pg concurrent client.query deprecation warning was observed again without test failure; the disposable container was removed. Full local E2E, browser/native device, mixed-version rolling deployment and staging/production validation are not asserted. Do not use development or production credentials. No application, test, dependency, migration or CI source change in this acceptance PR.

NA07, NA08 and NA11 have scoped NM08 evidence; NA09 and NA10 remain enforced. Final cross-stage NA01–NA15 reconciliation remains NM12. Technical NM08 scope ready for owner acceptance; release/Beta NO-GO and separate INF09 acceptance remain unchanged.

Next NM09.1: read-only infrastructure naming inventory against all N07 IN rules and NR009. Separate internal configuration aliases and Docker/Compose/CI source names from deployed resources, required check identities, secrets, external storage, DNS and persisted names. Design an incremental compatibility transition for GYM_API_INTERNAL_URL to OVRANTO_API_INTERNAL_URL; do not perform deployment, active resource renames or secret rotation without separate authorization.
