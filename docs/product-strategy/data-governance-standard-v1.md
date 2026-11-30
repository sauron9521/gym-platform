# OVRANTO — Data Governance & Data Lifecycle Standard v1.0

**Status:** Owner approved 2026-11-30; publication pending manual owner merge and verification in main. Implementation and acceptance are separate.

## Scope and canonical dependencies

This coordination standard supplements [S03](s03-privacy-data-ownership-v1.md), [S04](s04-legal-compliance-v1.md), [S05](s05-security-trust-v1.md), [S07](s07-product-analytics-experiments-v1.md), [S10](s10-ecosystem-integrations-v1.md), [DB08 and DB10](database-architecture-strategy-v1.md), [SEC01 and SEC08](application-security-engineering-strategy-v1.md), [AG03 and AG10](architecture-governance-strategy-v1.md), [API07](api-design-contract-management-strategy-v1.md) and [QA](testing-quality-assurance-strategy-v1.md). Their existing rules and approval gates remain authoritative; DG identifiers are cross-references, not competing policies or delivery epics.

## DG01–DG12

| ID   | Standard                   | Requirement                                                                                                                                                                                       |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DG01 | Data Asset Registry        | Extend existing DB08 Data Lifecycle Registry and SEC01 asset inventory through references; no parallel runtime registry.                                                                          |
| DG02 | Data Ownership Matrix      | Identify authoritative business owner, storage, allowed consumers and access boundary; use AG03 domain ownership.                                                                                 |
| DG03 | Data Classification        | Reuse SEC08 DC01–DC05; classify actual content, purpose and risk, not table names.                                                                                                                |
| DG04 | Data Lifecycle Management  | Collection minimization, validation, storage, authorized use/sharing, retention and erasure or anonymization.                                                                                     |
| DG05 | Data Retention Registry    | Reuse DB08 category schedule; record triggers, horizons, exceptions, dependencies, backup and recovery. Numeric horizons await legal/product review.                                              |
| DG06 | Account Erasure Workflow   | Identity-verified request, access revocation, resumable idempotent processing, scoped cleanup, verification and truthful status. Preserve lawful restricted exceptions and third-party ownership. |
| DG07 | Data Export & Portability  | Preserve S03/S10 formats, authorization, current scopes, versioning and protected delivery; no new export contract.                                                                               |
| DG08 | Data Quality & Integrity   | Domain-specific uniqueness, references, completeness, consistency and validity; use database constraints and domain validation where applicable.                                                  |
| DG09 | Data Provenance            | Record source and traceability for meaningful imported, derived or corrected data; no blanket provenance fields on every record.                                                                  |
| DG10 | Derived Data Governance    | Apply access, retention, erasure and freshness rules to caches, aggregates, analytics, exports and downstream copies; distinguish anonymous from pseudonymous data.                               |
| DG11 | Data Governance Testing    | Reuse QA, SEC and DB acceptance tests; add missing evidence only.                                                                                                                                 |
| DG12 | Data Governance Acceptance | Evidence checklist before Beta; does not replace independent Legal, Security, Reliability or owner release GO.                                                                                    |

## Inventory and ownership

Start with documentation, not a runtime module. Cover accounts/profile, authentication/sessions, trainer–athlete relationships, public/private exercises, programs, workouts, body measurements, notifications, audit, analytics and backups. These are inventory categories, not newly approved modules or database tables. Identify actual domain owners from main and resolve unknowns explicitly. Reuse existing SEC asset classifications and DB lifecycle metadata; never store secrets or user records in the registry.

## Lifecycle and quality

Preserve athlete-controlled sharing and revocation, trainer intellectual property and historical athlete access per S03/S04. Do not blindly cascade unrelated users' data. Reconcile account erasure across database, caches, media, exports, offline drafts, outbox, vendors and derived data as applicable. Reapply minimal protected deletion/revocation evidence before reopening restored service; reject stale replay. Preserve account-bound encrypted offline data and existing unsynced-draft safety. No promise of immediate universal physical erasure or indefinite retention.

Use PostgreSQL/Prisma, Zod, existing testing and logging tooling, fast-check where appropriate and approved storage tooling. No Data Lake, Data Warehouse, catalog platform, new dependency, schema or provider is authorized by this standard.

## Acceptance and delivery

- Inventory and ownership mapping verified against actual main; unresolved classifications and retention horizons explicitly tracked.
- Category retention approved before relevant real-data processing; no destructive retention activation without applicable approval.
- Identity-verified export and erasure, resumable failure recovery, former-trainer access revocation and cross-account isolation tested.
- Restore anti-resurrection and stale offline replay tested; logs and telemetry verified for sensitive-data redaction.
- Privacy Center, applicable native device evidence and independent S04/S05/S06 gates reviewed before Beta; owner GO remains separate.

Reuse existing delivery owners [#297](https://github.com/sauron9521/gym-platform/issues/297), [#286](https://github.com/sauron9521/gym-platform/issues/286), [#322](https://github.com/sauron9521/gym-platform/issues/322), [#324](https://github.com/sauron9521/gym-platform/issues/324), [#351](https://github.com/sauron9521/gym-platform/issues/351), [#352](https://github.com/sauron9521/gym-platform/issues/352), [#579](https://github.com/sauron9521/gym-platform/issues/579) and [#569](https://github.com/sauron9521/gym-platform/issues/569) where applicable. Reconcile gaps against existing issues before creating new ones. No implementation completion, issue closure, numeric retention, production activation or release authorization is inferred.
