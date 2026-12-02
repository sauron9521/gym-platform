# NM12 — Final scoped Naming Migration acceptance

Reviewed main [e16d0977](https://github.com/sauron9521/ovranto/commit/e16d09771a04af776ac38b823f91d30382ac65b3), 2026-12-02, after NM11.5 (#1211). Scope: implementation and governance of [N01–N10](README.md) and NM01–NM12. Technical acceptance is recommended for the delivered naming baseline, conditional on the acceptance PR's required checks and owner merge. Residual semantic, alias, security and operational work remains open; this is not universal convention compliance, AAR15, release, Production or Beta GO.

## Delivery reconciliation

| Stage | Merged evidence and disposition                                                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NM01  | #1085 strategy and #1086 inventory/agent guidance. Approved strategy and historical baseline preserved.                                                                                                                   |
| NM02  | #1087 product copy and #1088 OpenAPI title. Current title OVRANTO API.                                                                                                                                                    |
| NM03  | #1089 and #1105 application moves. Canonical Athlete and Website directories; historical service names and compatible task selectors intentionally retained.                                                              |
| NM04  | #1106 workspace migration. Root ovranto and all twelve app/shared-package manifests use the approved namespace.                                                                                                           |
| NM05  | #1108–#1112: [backend naming acceptance](nm05-backend-acceptance.md); five audience roots and eleven Core public contracts.                                                                                               |
| NM06  | #1113–#1122 and #1124–#1127: [backend naming acceptance](nm06-backend-acceptance.md) and [follow-up](nm06-follow-up-review.md); NR011 retired, bounded semantic refinements, risk-based residuals retained.               |
| NM07  | #1140/#1141 [client acceptance](nm07-client-acceptance.md), #1142 [partial NR012 retirement](nr012-web-alias-retirement.md); enforced client graph and exact peer ratchet.                                                |
| NM08  | #1143–#1147 [REST/database acceptance](nm08-final-acceptance.md); logical names and response schema corrections without changing physical schema or existing operation IDs.                                               |
| NM09  | #1148–#1151 [infrastructure acceptance](nm09-final-acceptance.md); canonical producers, dual-name compatibility, protected operational identities.                                                                        |
| NM10  | #1152–#1185 [repository and artifact evidence](nm10-cutover-inventory.md); repository renamed, both artifact eras and isolated cross-era rollback preserved; residual external consumers and second-copy deferral remain. |
| NM11  | #1188/#1190/#1209/#1210/#1211 [persisted identities](nm11-scoped-acceptance.md); all PI01–PI15 dispositions documented, no physical migration.                                                                            |
| NM12  | Current scoped acceptance record; owner merge and required checks pending.                                                                                                                                                |

The issue/PR ranges are navigation aids to the scoped evidence records, not assertions that every intervening PR belonged to naming. The previous acceptance documents are historical as-of reviews; do not edit their original pending/observed states retroactively.

## Fresh source and graph evidence

- Root workspace name ovranto; six canonical apps (admin, api, athlete, mobile, trainer, website) and six shared packages (api-client, datetime, design-tokens, domain, i18n, ui-web). All twelve manifests use @ovranto/*; all six shared packages have explicit exports. No legacy @gym/ matches in the root/app/package manifests or lockfile.
- Eleven tracked Core public-api.ts entries and five interface audience roots (admin, athlete, public, shared, trainer). API structural/dependency checks pass; 129 architecture fixture tests pass. The retired #src/* mapping is absent from current package imports, TypeScript and both Vitest configs.
- Canonical OpenAPI has 95 paths, 117 operations and 117 unique operation IDs. Fresh API build, document export and generated API-client regeneration produced no Git diff. A comparison against NM08.4 main 0bf335a6 confirms the Prisma tree, OpenAPI and generated client remain unchanged. Existing NM08 database parity and migration evidence remains historical; no live DB was inspected.
- Required workspace named/relative import gate and required client boundary gate both passed. All ten client profiles have zero errors; the five-app runtime set contains 538 modules, 1,957 outgoing records and 46 distinct registered peer records (each reproduced in its paired runtime profile). The peer baseline remains 42 Mobile, three Athlete and one Website. No new exception or broadened export.
- API resolver shadow: candidate 627 modules, 2,611 records, 71 Core alias records, zero unresolved, zero source-set differences, zero retained/relative findings. Raw diagnostics 77 = 67 known alias misclassifications and ten existing test edges. Baseline resolver reports 14 unresolved records. These are not proof of full declarative API-rule parity. Keep the AST/feature dependency enforcement authoritative and shadow advisory under #918/#920.
- 39 targeted tooling tests passed (workspace/client gates, negative fixtures, API shadow, persisted contracts, naming and repository identity). The source-only acceptance PR introduces no new scanner or suppression.

| Client  | Modules per profile | Outgoing records | Peer records | Errors |
| ------- | ------------------: | ---------------: | -----------: | -----: |
| Athlete |                 202 |              824 |            3 |      0 |
| Trainer |                  43 |              140 |            0 |      0 |
| Admin   |                  27 |               91 |            0 |      0 |
| Website |                  58 |              158 |            1 |      0 |
| Mobile  |                 208 |              744 |           42 |      0 |

The counts include graph-owned non-TS modules where applicable and are not runtime coverage or a count of independent vulnerabilities.

## CI and runtime evidence boundary

Verified [NM11.5 PR CI](https://github.com/sauron9521/ovranto/actions/runs/46829059038) and [Web integration](https://github.com/sauron9521/ovranto/actions/runs/46829059210) success on exact PR head 8475ab6e; affected-scope jobs may skip. At review independent [main CI](https://github.com/sauron9521/ovranto/actions/runs/46829738015) and [main integration](https://github.com/sauron9521/ovranto/actions/runs/46829737991) for e16d0977 were still running.

The preceding exact main a2460abe [CI](https://github.com/sauron9521/ovranto/actions/runs/46828632379) and [Web integration](https://github.com/sauron9521/ovranto/actions/runs/46828632487) passed: 26 CI jobs and all four real Web/PostgreSQL integration shards, including API Docker, all four web Docker builds, Windows Metro, coverage, operations, both API PostgreSQL shards and dependency audit. e16d0977 adds only NM11.5 documentation. The [NM07 evidence](nm07-client-acceptance.md), [NR012 evidence](nr012-web-alias-retirement.md) and [NM10 evidence](nm10-cutover-inventory.md) cover earlier client builds and isolated signed six-image publication/rollback. NM12 reruns API build/contract generation and static gates, not every full-stack build or signed release rehearsal. Installed Android/iOS upgrade, SSR/hydration and live host acceptance remain separate.

## NA01–NA15 acceptance dispositions

| ID   | Disposition                | Evidence or limitation                                                                                                                      |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| NA01 | Scoped pass                | Canonical brand/title and repository; external identity is independent.                                                                     |
| NA02 | Scoped pass                | Six canonical app directories and workspace manifests; compatible old task aliases intentionally retained.                                  |
| NA03 | Pass                       | Six explicit package export maps, workspace import gate and canonical namespace.                                                            |
| NA04 | Pass                       | Five audience roots, eleven Core contracts, current backend checks.                                                                         |
| NA05 | Scoped pass                | Enforced architecture and NR011; residual internal semantic naming remains risk-based NM06 work.                                            |
| NA06 | Scoped pass                | Ten client graph profiles, exact non-growing peer registry; NR012 remains partial.                                                          |
| NA07 | Pass in naming scope       | 95/117 stable paths/operations, NM08 comparison and fresh generation; API versioning/security separate.                                     |
| NA08 | Pass in naming scope       | Unchanged Prisma/migration tree since NM08.4; historical disposable database parity, not live catalog.                                      |
| NA09 | Scoped pass                | Existing gates and retired aliases verified; API shadow classification parity remains open.                                                 |
| NA10 | Conditional                | Required CI gates preserved; acceptance PR and latest main must be green before merge.                                                      |
| NA11 | Pass                       | Fresh canonical API generation and client types, zero diff.                                                                                 |
| NA12 | Scoped historical evidence | Previous exact-main full-stack build/integration and isolated signed rollback; current API build; real native/live deployment not accepted. |
| NA13 | Pass in PR scope           | Updated roadmap, registry, acceptance record and existing AGENTS.md guidance; docs checks required.                                         |
| NA14 | Scoped pass                | Existing issues/milestones read back and mapped; no closure, reassignment or duplicate roadmap.                                             |
| NA15 | Scoped pass                | Permanent, compatible, temporary and deferred external identities explicitly separated.                                                     |

## Exceptions and governance handoff

- NR001–NR008/NR010/NR011: source implementation reconciled; retain historical artifacts and compatibility exceptions. NR009 dual origin variables and standalone flags remain supported until adjacent-artifact and operator evidence permits retirement. NR012 Athlete/Website retired in #1142; Admin/Trainer/Mobile root aliases remain active and must not bypass the graph. Do not declare them retired globally.
- Permanent domain terms User/Profile, wire routes and operation IDs, physical Prisma names, versioned events and retry keys, framework conventions and historical records are not cosmetic debt. PI01–PI15 remain retained under NM11; real native, external consumers, Cloudflare and backup/monitoring gates are outstanding. No new GO.
- Keep the existing AST/API and workspace/client Dependency Cruiser gates and exact peer ratchet. Use baseline/shadow/parity/negative fixtures/owner review before promoting any new enforcement. No global barrel sweep, alias replacement or exception relaxation.

Issue readback on reviewed main: #380, #354, #393, #370, #918, #919, #920, #924, #1006, #711, #351 and #352 are OPEN. Existing milestones: #393 M02; #370/#924 M03; #354/#918/#919/#920 M05; #351/#352 M07; #380/#1006/#711 have no milestone. Keep these assignments unchanged. Functional owners and evidence obligations remain in the scoped records. Use #918/#920 for shadow/guardrail parity, #919 for narrow contracts, #1006 for client residuals, #393/#351 for external identity, #352 for Beta.

**Disposition:** NM01–NM11 delivered; NM12 final scoped acceptance proposed in this PR. After required CI and owner merge, close the naming migration sequence in scope, not the broader architecture issues. Next independently review Architecture Governance/AAR15 against the implementation registry and separate acceptance gates. No deployment, data change, release or Beta authorization.
