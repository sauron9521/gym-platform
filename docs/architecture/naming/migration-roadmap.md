# Naming migration roadmap and acceptance

## Baseline

Read-only inventory at main e74231043ad9db9aa7a77f45a347a8b8bd7a6811, 2026-11-30. PR #1084 already merged; core directory migration complete. Current app directories admin/api/landing/mobile/trainer/web; all 11 Core public-api.ts files present. Counts are tracked files, not occurrences or violations; historical references may remain.

| Pattern or scope                         |     Count |
| ---------------------------------------- | --------: |
| @gym/                                    |       298 |
| gym-platform                             |       196 |
| #src/                                    |       258 |
| #prisma/                                 |       138 |
| GYM_API_INTERNAL_URL                     |        47 |
| Workflow YAML files                      |        22 |
| API source index files                   |         6 |
| API Core public-api.ts                   |        11 |
| Web / Trainer / Admin source index files | 0 / 0 / 0 |
| Mobile / Landing source index files      |     5 / 1 |
| Shared package index files               |         7 |

Reproduce with git ls-files and git grep -l -F at the pinned SHA. Index count includes index.ts, index.tsx, index.js and index.d.ts under the listed scopes. No global AGENTS.md tracked at this baseline. API has NodeNext #src/#prisma paths and matching package imports; client tsconfigs use @/*. All six package manifests expose explicit exports. Full import graph, per-file semantic inventory, runtime checks, active DNS, secrets, registry and external identifiers remain to be verified. Counts alone do not justify a rewrite.

The [detailed naming and resolution inventory](inventory-2026-11-30.md) records the follow-up baseline and verified issue/milestone ownership.

## Existing issue ownership

Reuse [#380](https://github.com/sauron9521/gym-platform/issues/380) architecture roadmap and [#354](https://github.com/sauron9521/gym-platform/issues/354) E14; [#393](https://github.com/sauron9521/gym-platform/issues/393) brand and routing; [#370](https://github.com/sauron9521/gym-platform/issues/370) shared package boundaries; [#918](https://github.com/sauron9521/gym-platform/issues/918) dependency inventory; [#919](https://github.com/sauron9521/gym-platform/issues/919) narrow contracts; [#920](https://github.com/sauron9521/gym-platform/issues/920) guardrails; [#924](https://github.com/sauron9521/gym-platform/issues/924) scaffolding; [#1006](https://github.com/sauron9521/gym-platform/issues/1006) frontend boundaries; [#711](https://github.com/sauron9521/gym-platform/issues/711) tooling. These are related existing work, not automatically satisfied by naming. Check actual status, issue and milestone ownership before each implementation slice. No parallel duplicate roadmap or closure without evidence.

## Delivery sequence

| Stage         | Work and dependency                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NM01          | Strategy, glossary, registry, baseline, detailed audit and owner issue reconciliation; agent guidance.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| NM02          | Brand text and metadata; separate OpenAPI title metadata change with generation checks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| NM03          | web → athlete and landing → website, with necessary CI/build/doc changes; client aliases.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| NM04          | root name and @ovranto/* workspace names, lockfile and package exports; coordinate NM03 order after audit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| NM05.0        | src/api → src/interfaces; backend aliases and relocation registry; preserve all five audience roots.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| NM05.1–NM05.3 | auth, users and trainer-athletes renames, one module per PR; public-api.ts, DI and contract checks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| NM05.4        | [Backend naming acceptance](nm05-backend-acceptance.md); technical review complete, owner merge pending.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| NM06          | Risk-based internal naming and imports/barrels; [NM06.8 acceptance and residual work](nm06-backend-acceptance.md); NR011 accepted.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| NM07          | [Scoped client boundary acceptance](nm07-client-acceptance.md); F01.1–F01.6 merged, owner acceptance pending; NR012 and semantic residuals tracked; [Athlete/Website alias retirement](nr012-web-alias-retirement.md).                                                                                                                                                                                                                                                                                                                                                          |
| NM08          | [NM08.1 naming audit](nm08-contract-database-naming-audit.md); [NM08.2 response completeness](nm08-openapi-response-completeness.md); [NM08.3 profile units](nm08-profile-unit-names.md); [NM08.4 relationship Prisma names](nm08-relationship-prisma-names.md); [NM08.5 scoped acceptance](nm08-final-acceptance.md); technical acceptance merged in #1147; no wire or physical schema changes without separate GO.                                                                                                                                                            |
| NM09          | [NM09.1 infrastructure naming audit](nm09-infrastructure-naming-audit.md); [NM09.2–NM09.3 origin compatibility and producers](nm09-api-origin-compatibility.md); NR009 dual-name transition; [NM09.4–NM09.5 bounded build/tooling and mutable image names](nm09-build-tooling-image-names.md); [NM09.6 operational continuity](nm09-operational-continuity.md); [NM09.7 scoped acceptance](nm09-final-acceptance.md), merged in #1151; active resource cutovers require separate GO.                                                                                            |
| NM10          | [NM10.1 repository rename readiness](nm10-repository-rename-readiness.md); [NM10.2a repository trust identity](nm10-repository-identity.md); [NM10.2b full-stack artifact-era verification](nm10-full-stack-artifact-era.md); [NM10.2c full-stack digest and recovery model](nm10-full-stack-digest-recovery.md); [NM10.2d.1 API digest identity](nm10-api-digest-identity.md); [NM10.2d.2 API signed artifact verification](nm10-api-signed-artifact-era.md); project automation, inventory and separate owner GO before rename; preserve signed artifacts and required gates. |
| NM11          | Mobile, DNS, active resources and persisted identifiers assessment; separate owner GO per migration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| NM12          | Shadow checks, ratchet, full-stack acceptance, exception and issue reconciliation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

The [NM06 follow-up review](nm06-follow-up-review.md) records the remaining backend work and the first NM07 slice. The [NM07 client acceptance](nm07-client-acceptance.md) reconciles the completed client boundary implementation and separates residual naming, runtime and product work.

The earlier 41 work-package estimate is not a PR quota. N09 and N10 integrate into these stages rather than adding a parallel roadmap. Maintain green main after each merge, use an isolated worktree, verify local and required CI, and leave merge to the owner. Do not move historical evidence or change API/DB/runtime behavior as a cosmetic cleanup.

## Acceptance

| ID   | Evidence required                                              |
| ---- | -------------------------------------------------------------- |
| NA01 | Brand identity aligned                                         |
| NA02 | Application directories and selectors aligned                  |
| NA03 | Workspace namespace and exports verified                       |
| NA04 | Core modules and interfaces aligned                            |
| NA05 | Internal naming and import conventions verified                |
| NA06 | Frontend naming and slice contracts verified                   |
| NA07 | No unapproved API breaking changes                             |
| NA08 | No unapproved physical DB changes                              |
| NA09 | Architecture gates retained and alias parity tested            |
| NA10 | Required CI checks retained                                    |
| NA11 | Canonical API client generation verified                       |
| NA12 | Full-stack builds, runtime resolution and mobile bundle checks |
| NA13 | Current documentation and agent guidance                       |
| NA14 | Issues and milestones reconciled                               |
| NA15 | Exceptions/deferred external migrations documented             |

Acceptance is evidence-based; no release or Beta GO. Keep historical references and permanent exceptions. New checks use baseline/shadow/remediation/enforcement and ratchet; never weaken current gates.
