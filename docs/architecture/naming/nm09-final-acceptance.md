# NM09.7 — Scoped infrastructure naming acceptance

Reviewed main [68bdc5e6](https://github.com/sauron9521/gym-platform/commit/68bdc5e64ef08cf97b7c70da63c27ebae03ce7be), 2026-12-01. Baseline [c402fd44](https://github.com/sauron9521/gym-platform/commit/c402fd440d6e6ef6522ee2f1239fe36be44924ab). Scope: N07 source configuration, build tooling, mutable image tags and documented compatibility decisions; pending owner merge of this record. Not an acceptance of active infrastructure, release, Beta, security or broader architecture readiness.

## Merged evidence

| Work                          | PR / merge                                                               | CI                                                                             | Web / Integration E2E                                                          |
| ----------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| NM09.1 audit                  | [#1148](https://github.com/sauron9521/gym-platform/pull/1148) / a38fc20e | [Success](https://github.com/sauron9521/gym-platform/actions/runs/46631627396) | [Success](https://github.com/sauron9521/gym-platform/actions/runs/46631627237) |
| NM09.2–3 origin compatibility | [#1149](https://github.com/sauron9521/gym-platform/pull/1149) / 57a60431 | [Success](https://github.com/sauron9521/gym-platform/actions/runs/46633414379) | [Success](https://github.com/sauron9521/gym-platform/actions/runs/46633414063) |
| NM09.4–5 flags and image tags | [#1150](https://github.com/sauron9521/gym-platform/pull/1150) / 68bdc5e6 | [Success](https://github.com/sauron9521/gym-platform/actions/runs/46636302236) | [Success](https://github.com/sauron9521/gym-platform/actions/runs/46636302246) |

All exact-head workflows above completed successfully. #1149 and #1150 advisory static CI analysis also passed. Latest CI has 26 successful expanded jobs, including all four web Docker smoke jobs, API Docker, operations/backup/monitoring, observability, shadow validation, signed staging offline contracts, two API PostgreSQL E2E shards, coverage, Windows pre-push, browser fixture and quality gates. All four Web/real API PostgreSQL integration shards and aggregates passed (six jobs including discovery). Independent main push workflow results not retrieved.

## Aggregate delta and protected identities

68 files changed across merged NM09.1–5, +858/-190. A fresh exact comparison with the baseline confirms:

- 22 workflow files, same names/job definitions/check identities: CI differs only by two canonical API origin additions and eight approved mutable image-tag substitutions (where used). All other workflows byte-identical.
- Nine Compose files: production source differs only in runtime-local/migrate-local tags, full-stack source in four pilot tags and canonical origin addition. Every other Compose file byte-identical. All project, service, volume/network and digest identities preserved.
- 156 tracked protected operational, IaC, proxy, recovery, migration, generated API/HTTP and corresponding operational-script files byte-identical. The only excluded operational change is the shadow fixture's exact synthetic GYM_SHADOW_PRIVATE to OVRANTO_SHADOW_PRIVATE rename, with values, labels and fixture names retained. Lockfile byte-identical.
- No remaining non-documentation GYM_ tokens beyond GYM_API_INTERNAL_URL (54 lexical occurrences) and the four legacy standalone flags (four occurrences each). These are intentional readers, compatibility producers, cache inputs and regression fixtures, not 70 unique call sites. 17 distinct OVRANTO_ tokens in the equivalent tracked non-Markdown scan (includes tests). No blanket prefix migration of framework or operator config.
- New canonical API origin compatibility: all three applications support either valid alias and reject invalid/conflicting values; Docker pins both to the fixed compiled origin. New standalone build producers use four canonical flags; legacy readers remain and conflicts reject. Actual independent Turbo hash changes verified in #1149/#1150; both config aliases and all eight flag inputs included. Website locale-publication cache omission corrected without changing policy.
- Six legacy service/timer pairs, four metrics textfiles, 53 legacy metric/prefix tokens, five rule groups with 33 alerts and 14 recording rules, existing Grafana UID, backup prefix and physical storage identities explicitly protected by [NM09.6](nm09-operational-continuity.md). No actual live host/cloud/secret/DNS/account/volume inspection or mutation.

## IN01–IN20 disposition

| Rule | Scoped disposition                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------- |
| IN01 | Source environment identities inventoried; staging canonical names retained, legacy projects protected.                    |
| IN02 | Environment roots and release channels unchanged; existing environment isolation gates remain.                             |
| IN03 | Source resource names inventoried, active inventory and any cutover separately gated.                                      |
| IN04 | Eight mutable image tags migrated, project/volume identities unchanged.                                                    |
| IN05 | Signed release artifacts, digest overrides and immutable component identities byte-identical.                              |
| IN06 | NR009 canonical origin and four standalone flags, internal test keys migrated; aliases retained until retirement evidence. |
| IN07 | Framework/operator and LANDING_* input contracts preserved; Website hash corrected.                                        |
| IN08 | Configuration and synthetic fixtures distinguished from secrets/product settings; no secret read.                          |
| IN09 | CI command tags migrated, workflow/job/artifact identities preserved.                                                      |
| IN10 | Conventional commits and topic branch verified for this stage; no history/default branch change.                           |
| IN11 | Existing secret references unchanged; actual environment scope/rotation not verified.                                      |
| IN12 | Source proxy configuration identical; DNS/active domains remain NM11.                                                      |
| IN13 | IaC and service files unchanged, no real apply.                                                                            |
| IN14 | Existing labels/tags preserved; actual provider inventory not established.                                                 |
| IN15 | Observability compatibility inventory/runbook; producers/consumers preserved.                                              |
| IN16 | Backup/storage naming runbook, existing physical identity and recovery contracts preserved.                                |
| IN17 | Exact comparisons preserve signed, HTTP, physical DB and operational contracts.                                            |
| IN18 | No data mutation or destructive migration; future cutover requires recovery evidence.                                      |
| IN19 | Existing CI gates unchanged and all affected exact-head workflows passed.                                                  |
| IN20 | No owner GO inferred for active operations; separate authorization required.                                               |

## R1–R15 reconciliation

| Finding | Disposition                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------- |
| R1      | NR009 compatibility/producers merged in #1149; retirement pending operator and adjacent-release evidence.                  |
| R2      | Four canonical standalone build flags merged in #1150; legacy readers and cache inputs retained pending scoped retirement. |
| R3      | Four synthetic tooling/fixture key names atomically updated in #1150.                                                      |
| R4      | Retain existing framework, product and operator inputs; no blanket prefixing.                                              |
| R5      | Legacy Compose projects and data mounts protected; OP4 actual inventory/recovery gate.                                     |
| R6      | Eight mutable tags updated in #1150; signed component identities untouched.                                                |
| R7      | Staging project and digest overlay identities retained.                                                                    |
| R8      | CI exact command-only delta; required identities unchanged, actual ruleset verification remains separate.                  |
| R9      | Repository/GHCR and external integrations require NM10 separate GO.                                                        |
| R10     | Six service/timer pairs and host paths protected; OP2 continuity and rollback gate.                                        |
| R11     | Metric/textfile/alert/dashboard inventory; OP3 separate parity/retention/delivery gate.                                    |
| R12     | DB, backup and storage identifiers protected; OP4 restore/data continuity gate.                                            |
| R13     | Proxy source unchanged; Mobile, DNS and external identity under NM11.                                                      |
| R14     | IaC roots/labels unchanged; active inventory and provider apply separately authorized.                                     |
| R15     | Secret references and workflow/check identities unchanged; actual environment scope separate.                              |

## Acceptance boundary and next stage

The earlier implementation PRs provide 692 app and 564 tooling tests in #1149 and 776 app and 574 tooling tests in #1150, six fresh image targets, four web Docker smoke suites, offline monitoring validation, actual Turbo hashes and full pre-push evidence. Local pilot old-image smoke in #1149 is **not** signed adjacent-release rollback. The current record rechecked protected source identities, all 574 root tooling tests across 84 files, and all three documentation checks successfully; it does not repeat all runtime builds, provision a host or perform a production backup or restore.

NA07/NA08 compatibility and NA09/NA10 gate evidence remain intact; final NA01–NA15 cross-stage reconciliation stays NM12. Technical source scope of NM09 ready for owner acceptance with explicitly retained compatibility contracts and separately gated work. Do not mark active resource migration, secret scope, metrics parity, signed rolling rollback, release/Beta or INF09 accepted by merging this record. No new duplicate issue or closure. Keep the independent deployment NO_GO and closed Beta NO_GO.

Next NM10.1: read-only repository rename readiness inventory and explicit impact analysis (remotes, protected checks/rulesets, GitHub Actions references, releases, GHCR, deployment manifests, integrations and local checkout). The approved brand target is ovranto; actual repository rename and GHCR migration still require separate owner GO. No rename or external mutation is authorized by this document.
