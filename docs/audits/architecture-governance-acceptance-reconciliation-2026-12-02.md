# Architecture Governance acceptance reconciliation — AAR15.1

Reviewed main [76e1d53f](https://github.com/sauron9521/ovranto/commit/76e1d53f5071a7d9ab2b18a5a0ce5aa9687ffa30), 2026-12-02. This is AGI03/04/05/06/07/08 evidence reconciliation, not final owner AAR15 acceptance. Preserve the [approved AG01–AG10 strategy](../product-strategy/architecture-governance-strategy-v1.md), existing issues, priorities and independent gates. No implementation, runtime mutation or issue closure.

## Evidence index

| ID  | Evidence and limits                                                                                                                                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | [AG01–AG10](../product-strategy/architecture-governance-strategy-v1.md), merged #1090; policy approval does not prove execution.                                                                                                                   |
| E2  | [ABI08](../architecture/adr-010-abi08-final-acceptance.md), [ADR-007](../architecture/adr-007-pragmatic-clean-architecture.md), Core move #1084; #909 and #718 CLOSED at review; accepted scope only.                                              |
| E3  | [NM12](../architecture/naming/nm12-final-acceptance.md), merged #1212; 129 backend/39 tooling tests, ten client profiles, 46 peer records, OpenAPI/client zero diff. NR009 and partial NR012 residuals retained.                                   |
| E4  | [SA01](architecture-baseline-acceptance-2026-11-30.md), SA02a/b #1096/#1097 and SA03a–f #1098–#1103; bounded graph, contract and guard evidence, not whole-application runtime parity.                                                             |
| E5  | [Client boundary enforcement](client-boundary-enforcement-2026-12-01.md), [ADR-006](../architecture/adr-006-shared-package-boundaries.md), [ADR-011](../architecture/adr-011-client-fsd-boundaries.md); actual native install/upgrade independent. |
| E6  | [SA01 runtime inventory](architecture-runtime-inventory-2026-11-30.md), [NM11 persisted identities](../architecture/naming/nm11-scoped-acceptance.md); historical observations are not a current deployed environment inventory.                   |
| E7  | [Home staging plan](../../infra/docker/home-hosted-staging.md), [Beta gates](../beta-readiness-gates.md); operational and horizontal acceptance remain independent.                                                                                |
| E8  | [Root AGENTS.md](../../AGENTS.md), [documentation maintenance](../documentation-maintenance.md), [ADR register](../architecture/README.md); documentation checks verify tracked links/reachability, not all external URLs or ADR semantics.        |

The preceding main e16d0977 CI and integration completed successfully ([CI](https://github.com/sauron9521/ovranto/actions/runs/46829738015), [E2E](https://github.com/sauron9521/ovranto/actions/runs/46829737991)). NM12 PR #1212 checks were successful for all non-skipped jobs. Reviewed main 76e1d53f [CI](https://github.com/sauron9521/ovranto/actions/runs/46830815480) and [integration](https://github.com/sauron9521/ovranto/actions/runs/46830815313) were running during review. Reuse exact-SHA NM12 tests; this PR changes documentation only, so no fresh full runtime suite is claimed.

## Implementation registry — 100 logical groups

Status definitions use the approved strategy vocabulary. Verified means concrete evidence for the stated bounded deliverable; Implemented means a source or policy artifact exists, not comprehensive behavioral acceptance; Partial means remaining implementation or evidence; Planned means outstanding without accepted evidence in this review; Continuous means recurring governance; Deferred means conditional or explicitly postponed work. Statuses are reviewer assessments, not GitHub issue state changes. For documentation introduced here, Implemented is conditional on this PR's merge. These are logical groups, not an implementation percentage. Evidence keys identify the source for each group; the last column names existing owner issues and limitations.

### AG01 — AGF

| Group | Scope                          | State       | Evidence | Disposition / owning issue                                                           |
| ----- | ------------------------------ | ----------- | -------- | ------------------------------------------------------------------------------------ |
| AGF01 | Decision inventory             | Verified    | E1/E2/E3 | Canonical strategy and approval register; #380                                       |
| AGF02 | Principles registry            | Implemented | E1/E2/E3 | AP01–AP15 published; #380                                                            |
| AGF03 | Decision hierarchy             | Implemented | E1/E2/E3 | GOV01–05 and AG01 published; #380                                                    |
| AGF04 | ADR lifecycle                  | Partial     | E1/E2/E3 | ADR register exists; lifecycle metadata consistency review remains; #380             |
| AGF05 | Decision classification        | Implemented | E1/E2/E3 | ADL01–05 published; #380                                                             |
| AGF06 | Cross-strategy conflict review | Continuous  | E1/E2/E3 | Resolve conflicts per approved hierarchy; #380                                       |
| AGF07 | Enforcement inventory          | Partial     | E1/E2/E3 | SA01/NM12 bounded coverage; shadow parity #918/#920                                  |
| AGF08 | Review checklist               | Partial     | E1/E2/E3 | AGENTS.md guidance exists; systematic review checklist evidence pending; #380        |
| AGF09 | Exceptions governance          | Partial     | E1/E2/E3 | Naming/architecture exceptions recorded; consolidated lifecycle review pending; #920 |
| AGF10 | AG01 acceptance                | Partial     | E1/E2/E3 | AAR01–15 reconciliation; owner decision pending; #380                                |

### AG02 — BM

| Group | Scope                       | State       | Evidence | Disposition / owning issue                                                            |
| ----- | --------------------------- | ----------- | -------- | ------------------------------------------------------------------------------------- |
| BM01  | Backend inventory           | Verified    | E2/E3/E4 | SA01 and NM12 bounded inventory; #918                                                 |
| BM02  | Module profiles             | Implemented | E2/E3/E4 | MP01–04 defined; per-module review remains; #354                                      |
| BM03  | Component responsibilities  | Implemented | E2/E3/E4 | ADR-007/010 and AG02; #354                                                            |
| BM04  | Service/use-case selection  | Partial     | E2/E3/E4 | Accepted pragmatic pilots; further work risk-based; #919                              |
| BM05  | Domain policy boundaries    | Partial     | E2/E3/E4 | Opt-in enforcement; legacy coverage limited; #920                                     |
| BM06  | Repositories/ports/adapters | Partial     | E2/E3/E4 | Existing feature ownership; avatar storage gap #921                                   |
| BM07  | Public contracts            | Partial     | E2/E3/E4 | 11 entrypoints; SA02a/b delivered, further consumer review #919                       |
| BM08  | Transactions/DI             | Partial     | E2/E3/E4 | ABI08 scoped composition evidence; operation-specific runtime tests independent; #354 |
| BM09  | Naming/templates            | Partial     | E2/E3/E4 | NM12 merged; scaffolding pilot #924 open                                              |
| BM10  | Backend acceptance          | Partial     | E2/E3/E4 | ABI/CA accepted; AAR07/08 residuals remain; #380                                      |

### AG03 — DCX

| Group | Scope                         | State       | Evidence | Disposition / owning issue                                                    |
| ----- | ----------------------------- | ----------- | -------- | ----------------------------------------------------------------------------- |
| DCX01 | Domain dependency inventory   | Verified    | E2/E3/E4 | SA01 bounded inventory; #918                                                  |
| DCX02 | Domain classification         | Implemented | E2/E3/E4 | DM01–04 published; #380                                                       |
| DCX03 | Contexts/data ownership       | Partial     | E2/E3/E4 | AG03 logical map; detailed current map review; #354                           |
| DCX04 | Public cross-domain contracts | Partial     | E2/E3/E4 | SA02a/b delivered; remaining review #919                                      |
| DCX05 | Communication patterns        | Implemented | E2/E3/E4 | CM01–05 standard; operation-level verification independent; #354              |
| DCX06 | Transaction ownership         | Partial     | E2/E3/E4 | Existing Prisma and outbox patterns; invariant audit per operation; #568/#288 |
| DCX07 | Events/outbox                 | Partial     | E2/E3/E4 | Persisted v1 contracts and dispatcher source; delivery acceptance #568/#569   |
| DCX08 | Consistency                   | Partial     | E2/E3/E4 | Critical operation/retry/security evidence remains; #288/#324                 |
| DCX09 | Cycle prevention              | Partial     | E2/E3/E4 | Enforced scoped graph; API shadow gaps #920                                   |
| DCX10 | Domain acceptance             | Partial     | E2/E3/E4 | AAR06/07 evidence incomplete beyond scoped baseline; #380                     |

### AG04 — DME

| Group | Scope                       | State       | Evidence | Disposition / owning issue                                 |
| ----- | --------------------------- | ----------- | -------- | ---------------------------------------------------------- |
| DME01 | Dependency inventory        | Verified    | E2/E3/E4 | SA01/NM12 exact scoped baselines; #918                     |
| DME02 | Enforcement layers          | Implemented | E2/E3/E4 | AE01–06 approved; existing independent gates; #920         |
| DME03 | Workspace boundaries        | Verified    | E2/E3/E4 | NM12 workspace import gate passed; #370                    |
| DME04 | Backend feature rules       | Partial     | E2/E3/E4 | AST checks and SA03a opt-ins; broader legacy coverage #920 |
| DME05 | Public API enforcement      | Partial     | E2/E3/E4 | Core contracts and narrow SA02 slices; #919                |
| DME06 | Alias/type-only enforcement | Partial     | E2/E3/E4 | NR011 retired; NR012 partial; API shadow parity #920/#1006 |
| DME07 | Cycle checks                | Partial     | E2/E3/E4 | Bounded enforced graphs; not all-file/runtime proof; #920  |
| DME08 | Declarative migration       | Partial     | E2/E3/E4 | SA03b–f shadow; 77 raw classifications remain; #920        |
| DME09 | Fitness/ratchet             | Partial     | E2/E3/E4 | Client exact peer ratchet verified; broader FF review #918 |
| DME10 | Enforcement acceptance      | Partial     | E2/E3/E4 | No weakening; full parity remains open; #920               |

### AG05 — APB

| Group | Scope                       | State       | Evidence | Disposition / owning issue                                                         |
| ----- | --------------------------- | ----------- | -------- | ---------------------------------------------------------------------------------- |
| APB01 | App/package inventory       | Verified    | E1/E3/E5 | Six apps/six shared packages at NM12; #370                                         |
| APB02 | App ownership matrix        | Implemented | E1/E3/E5 | AG05 and ADR-005/006; #354                                                         |
| APB03 | FSD slice boundaries        | Verified    | E1/E3/E5 | F01.1–6; ten NM12 profiles zero errors; #1006                                      |
| APB04 | Shared code classification  | Implemented | E1/E3/E5 | SH01–05 approved; #370                                                             |
| APB05 | Extraction governance       | Continuous  | E1/E3/E5 | App-local first, review actual shared need; #370                                   |
| APB06 | Runtime compatibility       | Partial     | E1/E3/E5 | Explicit exports/graph/build history; actual native behavior separate; #370/#352   |
| APB07 | API client/state boundaries | Partial     | E1/E3/E5 | Generated contract reproducible; account-scoped state/native acceptance; #324      |
| APB08 | Shared UI architecture      | Partial     | E1/E3/E5 | Tokens/web package present; cross-platform visual and a11y acceptance; #370        |
| APB09 | Independent app lifecycle   | Partial     | E1/E3/E5 | Affected builds and signed six-image pilot; actual release gates independent; #351 |
| APB10 | App/package acceptance      | Partial     | E1/E3/E5 | APA01–10 review in owning work; #370/#1006                                         |

### AG06 — AEV

| Group | Scope                     | State       | Evidence | Disposition / owning issue                                            |
| ----- | ------------------------- | ----------- | -------- | --------------------------------------------------------------------- |
| AEV01 | Debt inventory            | Partial     | E1/E3/E6 | SA01/NM12 residuals; consolidate current issue evidence; #380         |
| AEV02 | Debt classification       | Implemented | E1/E3/E6 | TD01–10 and risk priorities defined; #380                             |
| AEV03 | GitHub debt registry      | Partial     | E1/E3/E6 | Issues exist; consistent debt metadata/review triggers remain; #380   |
| AEV04 | Refactoring framework     | Implemented | E1/E3/E6 | RF01–10 and scoped PR policy; #380                                    |
| AEV05 | Legacy lifecycle          | Partial     | E1/E3/E6 | NM12 retention/retirement evidence; remaining compatibility #393/#920 |
| AEV06 | Strangler approach        | Continuous  | E1/E3/E6 | Use only for justified scoped changes; #354                           |
| AEV07 | Incremental migration     | Verified    | E1/E3/E6 | ABI/NM staged merges and evidence; #354                               |
| AEV08 | Adaptive budget/economics | Continuous  | E1/E3/E6 | Guidance approved; validate against actual product capacity; #380     |
| AEV09 | Exit criteria             | Partial     | E1/E3/E6 | AAR gate reconciliation, unresolved contract/coverage risk; #380      |
| AEV10 | Evolution acceptance      | Partial     | E1/E3/E6 | Owner architecture decision not yet granted; #380                     |

### AG07 — AOM

| Group | Scope                     | State       | Evidence | Disposition / owning issue                                                |
| ----- | ------------------------- | ----------- | -------- | ------------------------------------------------------------------------- |
| AOM01 | Metric inventory          | Partial     | E1/E3/E4 | SA01/NM12 graph observations; complete FM coverage not established; #918  |
| AOM02 | Fitness registry          | Implemented | E1/E3/E4 | FM01–15 and FF01–10 defined; #918                                         |
| AOM03 | Dependency graphs         | Partial     | E1/E3/E4 | Bounded API/workspace/client graphs; resolution parity #920               |
| AOM04 | Coupling/cohesion metrics | Planned     | E1/E3/E4 | Measure consistent fan-in/out only if justified; #918                     |
| AOM05 | Complexity/change metrics | Planned     | E1/E3/E4 | No comparable fresh CX baseline in inspected evidence; #918/#335          |
| AOM06 | Reproducible baseline     | Verified    | E1/E3/E4 | SA01 accepted scoped and NM12 refreshed; #918                             |
| AOM07 | Regression/ratchet        | Partial     | E1/E3/E4 | Existing enforced guards and 46 peer records; wider metric baselines #920 |
| AOM08 | Reporting                 | Partial     | E1/E3/E4 | Pinned audit reports; standardized periodic evidence remains; #918        |
| AOM09 | Trends/health score       | Deferred    | E1/E3/E4 | Optional score deferred until credible measurements; #380                 |
| AOM10 | Observability acceptance  | Partial     | E1/E3/E4 | Graph/fitness partial; no composite score; #380                           |

### AG08 — ASE

| Group | Scope                      | State       | Evidence    | Disposition / owning issue                                       |
| ----- | -------------------------- | ----------- | ----------- | ---------------------------------------------------------------- |
| ASE01 | Scalability baseline       | Verified    | E1/E2/E6/E7 | SA01c bounded source/runtime inventory; #918                     |
| ASE02 | Maturity model             | Implemented | E1/E2/E6/E7 | SM01–06 published; deployment stage not inferred; #380           |
| ASE03 | Stateless readiness        | Partial     | E1/E2/E6/E7 | Local avatars and distributed-job gaps; #921/#923                |
| ASE04 | Multi-instance evidence    | Planned     | E1/E2/E6/E7 | No actual two-replica acceptance; #923                           |
| ASE05 | Database connection budget | Partial     | E1/E2/E6/E7 | Existing Prisma pool configuration; aggregate measurement #922   |
| ASE06 | Shared storage             | Partial     | E1/E2/E6/E7 | Local disk storage observed; narrow port/remote readiness #921   |
| ASE07 | Independent workers        | Deferred    | E1/E2/E6/E7 | PostgreSQL outbox retained; measure before extraction; #568/#569 |
| ASE08 | Extraction governance      | Continuous  | E1/E2/E6/E7 | SE/SEL standard; no service extraction authorized; #380          |
| ASE09 | Kubernetes adoption        | Deferred    | E1/E2/E6/E7 | Compose-first; thresholds and owner GO required; #588            |
| ASE10 | Scalability acceptance     | Partial     | E1/E2/E6/E7 | Separate from architecture, actual runtime evidence #923         |

### AG09 — ADD

| Group | Scope                       | State       | Evidence    | Disposition / owning issue                                                           |
| ----- | --------------------------- | ----------- | ----------- | ------------------------------------------------------------------------------------ |
| ADD01 | Documentation inventory     | Partial     | E1/E2/E3/E5 | Thematic indexes/SA01/NM01; full map inventory pending; #380                         |
| ADD02 | Documentation structure     | Implemented | E1/E2/E3/E5 | Canonical indexes and maintenance standard; #380                                     |
| ADD03 | C4 context/container maps   | Partial     | E1/E2/E3/E5 | Existing architecture diagrams/inventory; current C4 completeness not verified; #380 |
| ADD04 | Architecture maps           | Partial     | E1/E2/E3/E5 | SA01 composition and logical ownership; AM01–10 reconciliation; #918                 |
| ADD05 | ADR/module docs             | Partial     | E1/E2/E3/E5 | ADR register/feature inventories; risk-based current docs review; #380               |
| ADD06 | Generated docs/contracts    | Verified    | E1/E2/E3/E5 | NM12 OpenAPI/client zero diff; #711                                                  |
| ADD07 | Scaffolding                 | Planned     | E1/E2/E3/E5 | Existing #924 pilot not accepted; #924                                               |
| ADD08 | Agent standards             | Implemented | E1/E2/E3/E5 | Root AGENTS.md delivered #1086; #380                                                 |
| ADD09 | Documentation quality gates | Verified    | E1/E2/E3/E5 | docs:check and contract generation; #711                                             |
| ADD10 | DX acceptance               | Partial     | E1/E2/E3/E5 | C4/maps/scaffolding scope remains; #380                                              |

### AG10 — AGI

| Group | Scope                      | State       | Evidence | Disposition / owning issue                                |
| ----- | -------------------------- | ----------- | -------- | --------------------------------------------------------- |
| AGI01 | Strategy consolidation     | Verified    | E1/E3/E8 | #1090 canonical AG01–10; #380                             |
| AGI02 | Publication                | Verified    | E1/E3/E8 | Merged canonical strategy/indexes; #380                   |
| AGI03 | Implementation registry    | Implemented | E1/E3/E8 | 100 group dispositions in this PR; #380                   |
| AGI04 | Issue reconciliation       | Implemented | E1/E3/E8 | Current owner issue/milestone readback; #380              |
| AGI05 | Core/naming reconciliation | Verified    | E1/E3/E8 | #1084 and #1212 merged; #354/#393                         |
| AGI06 | Delivery roadmap           | Implemented | E1/E3/E8 | Eight approved phases, current sequence recorded; #380    |
| AGI07 | Acceptance registry        | Implemented | E1/E3/E8 | AAR01–15 evidence matrix in this PR; #380                 |
| AGI08 | Acceptance evidence        | Partial     | E1/E3/E8 | Scoped evidence linked; outstanding criteria remain; #380 |
| AGI09 | Continuous governance      | Continuous  | E1/E3/E8 | Risk-based review cadence and evidence refresh; #380      |
| AGI10 | Final owner acceptance     | Partial     | E1/E3/E8 | AAR15 not granted by registry PR; #380                    |

Registry totals (bounded reviewer classification): 15 Verified, 20 Implemented, 52 Partial, 6 Continuous, 4 Planned, 3 Deferred. Do not aggregate these counts into a health score or treat Continuous/Deferred as failures or Verified as global acceptance.

## AAR01–AAR15 acceptance matrix

| Gate  | Disposition       | Evidence / remaining condition                                                                                                          |
| ----- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| AAR01 | Verified          | AG01–10 published #1090 (E1).                                                                                                           |
| AAR02 | Partial           | ADR register and historical reconciliation E2/E8; current decision/exception traceability review remains.                               |
| AAR03 | Verified (scoped) | ABI01–08 accepted, #909 closed.                                                                                                         |
| AAR04 | Verified (scoped) | Pragmatic Clean Architecture CA01–09 accepted, #718 closed.                                                                             |
| AAR05 | Verified (scoped) | Core move #1084; NM12 #1212 merged, no new directory decision.                                                                          |
| AAR06 | Partial           | Domain map/policies and scoped composition; actual ownership/transaction review #354/#919/#568.                                         |
| AAR07 | Partial           | SA02a/b delivered; broader public contract and symbol/consumer review #919/#370.                                                        |
| AAR08 | Partial           | Current enforced gates pass in NM12; 67 alias misclassifications and ten existing test edges remain advisory; #920.                     |
| AAR09 | Verified (scoped) | Ten client graph profiles and app ownership; no claim of all F01–10 or device acceptance.                                               |
| AAR10 | Partial           | Explicit exports/workspace boundary gate; consumer/runtime compatibility review #370.                                                   |
| AAR11 | Verified (scoped) | SA01 baseline accepted, refreshed bounded evidence NM12; #918 remains open.                                                             |
| AAR12 | Partial           | AGENTS/docs/contract checks; current C4/maps and ADR consistency review remains.                                                        |
| AAR13 | Partial           | Prior required CI and runtime evidence linked; latest main pending at review; applicable remaining runtime evidence must be identified. |
| AAR14 | Partial           | Registry above identifies residuals; debt review/stop conditions and owner disposition still required.                                  |
| AAR15 | Not accepted      | Separate explicit owner decision only after applicable gates and residual scope review; no automatic GO from merge.                     |

## Existing ownership and next work

GitHub issue readback at review: #718 and #909 CLOSED; #353/#354/#380, #918–#924, #370/#711/#1006, #568/#569/#376, #288/#290/#293/#948/#324, #351/#352/#393/#588/#335/#316 OPEN. Current milestones: M01 #288/#290/#293/#948; M02 #393; M03 #370/#921/#922/#924/#335/#316; M05 #354/#918/#919/#920; M06 #324; M07 #923/#351/#352. No milestone/status/priority changes. #1053 remains an independent infrastructure PR, not a naming gate.

Retain eight approved phases: publication, baseline, Core/naming reconciliation delivered within recorded scope; boundaries/contracts and observability/DX partially delivered; scalability separately gated; final acceptance pending; continuous evolution ongoing.

Next bounded review (AAR15.2 candidate): reconcile remaining #919 cross-feature symbol/DI contracts, #920 inner-layer enforcement and resolver parity, and #370 shared package consumers against actual current source. Select only concrete material gaps and preserve existing guards; no automatic new refactor. Then review AAR12/AAR14 documentation/debt evidence and confirm applicable AAR13 checks. Preserve #921–#923 as independent horizontal readiness work, #924 as optional DX, and critical security #948/#288/#290/#293 plus #324 ahead of optional cleanup. Do not require K8s or service extraction to accept the modular-monolith baseline.

**Disposition:** evidence reconciliation proposed; final Architecture Acceptance remains pending, Production/Beta NO_GO. Use owner review after green CI. No new approval, architecture issue closure, actual deployment, security or scalability acceptance is implied.

## AAR15.5d / AAR15.6 — Incremental evidence update

Reviewed main [1337bf0](https://github.com/sauron9521/ovranto/commit/1337bf0077dd99be2f71064b35bac2ef22ad6d47), 2026-12-03. This addendum supersedes only the evidence counts and bounded dispositions below, not the historical AAR15.1 registry or its status totals.

- AAR07 / BM07 / DCX04 / DME05: AAR15.2–4 delivered the targeted narrow injected read contracts and strict pair guards for the reviewed Accounts, Workouts, Exercises, Authentication, Training Programs and Relationships consumers. See the [public contract reconciliation](architecture-public-contracts-reconciliation-2026-12-02.md). Remain Partial pending complete consumer/operation evidence and owner review #919.
- AAR08 / DME06–08 / DME10: AAR15.5d verifies scoped API literal coverage: zero unexplained missing pairs, zero unresolved candidate records and zero retained violations at the pinned SHA. Supersedes the older 77-classification observation with 70 raw classifications (60 alias and ten exact metadata-test edges), retained as advisory. Remain Partial for blocking-rule parity/cutover and broader legacy inner-layer scope #920. No required gate replaced.
- AAR10 / DME03: AAR15.6 verifies actual consumer sets for all six shared packages, explicit export/dependency alignment in the bounded literal inventory, workspace boundaries, ten client profiles and existing package tests/typechecks. See [ADR-006](../architecture/adr-006-shared-package-boundaries.md). AAR10 remains Partial for runtime/device/version compatibility and owner acceptance #370; DME03 remains Verified for scoped workspace boundary enforcement.

On the pinned checkout: API architecture fixtures 144/144, selected root architecture fixtures 34/34, shared package tests 97/97, two package typechecks and required workspace/client guards passed. This update records the evidence without declaring a new implementation percentage, closing issues, changing production infrastructure, approving release gates or granting AAR15. Remaining AAR12 documentation/maps/ADR consistency, AAR14 debt and applicable AAR13 evidence need review; prioritize independent security and Beta blockers over optional architecture cleanup.

## AAR12 / AAR14 — Documentation, residual debt and acceptance handoff

Reviewed main [64da6a8](https://github.com/sauron9521/ovranto/commit/64da6a8f3cb305aa51bd3ba4685046b65a2bbb3a), 2026-12-03, following merged #1251. PR #1251 CI and Web / Integration E2E were successful ([CI](https://github.com/sauron9521/ovranto/actions/runs/47097872165), [E2E](https://github.com/sauron9521/ovranto/actions/runs/47097871924)); independent main workflows [CI](https://github.com/sauron9521/ovranto/actions/runs/47098214358) and [E2E](https://github.com/sauron9521/ovranto/actions/runs/47098214239) were running at initial review.

### AAR12 — Architecture documentation

The [current system maps](../architecture/current-system-maps.md) index all ten AM scopes, with source-based C4-style context and container views, module composition, schema responsibility groups, and links to existing detailed contracts and evidence. The [ADR register](../architecture/README.md) retains historic decisions and adds implementation readback for ADR-005–011. Six application and six package READMEs are present. Existing documentation ownership, AGENTS.md and canonical strategies remain authoritative. The maps describe source/configuration, not a deployed topology or verified authorization behavior. Scope is a current documentation baseline; complete operation-level data ownership, exception lifecycle and ongoing maintenance remain separately reviewable.

### AAR14 — GitHub-first residual debt review

GitHub issues remain the registry of record, with their existing priorities and owners. This snapshot groups assessed residuals for review; issue numbers are stable debt references, not new tickets. Categories use TD01–TD10. Effort and named individual assignees are not inferred; estimate and assign in the owning issue before implementation. No change to issue state, priority or accepted exceptions.

| Existing issue(s)      | Category         | Observed residual / impact                                                                                            | Resolution and acceptance / review trigger                                                                                                               |
| ---------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #288, #290, #293, #948 | TD07, TD04       | Open P0 security and authorization evidence; release exposure                                                         | Continue existing permission, MFA, session revocation and deletion checks; require scoped regression and independent security acceptance before release. |
| #324                   | TD04, TD06       | Open P0 native workout reconciliation; data integrity                                                                 | Device resume/reopen and real API regression evidence before native acceptance.                                                                          |
| #919                   | TD01, TD04       | Narrow reviewed contracts delivered; remaining operation/consumer evidence incomplete                                 | Review actual consumers and DI/transaction evidence before any additional pair-specific refactor.                                                        |
| #920, #918             | TD01, TD04       | Scoped resolver coverage proven, 70 raw classifications retained; broader inner-layer/exception review outstanding    | Keep current blocking guards; require negative fixtures, current source evidence and owner approval before rule cutover.                                 |
| #370, #1006, #367      | TD01, TD04       | Six package consumer sets and ten client profiles verified; residual native/browser/runtime and compatibility cleanup | Targeted cross-platform/version evidence and actual usage review before changing exports or removing compatibility paths.                                |
| #921, #922, #923       | TD05, TD06       | Horizontal avatar storage, connection budget and two-replica coordination                                             | Independent readiness checks under intended deployment topology; not a prerequisite for a single-instance architecture solely by symmetry.               |
| #568, #569, #579, #563 | TD04, TD06, TD05 | Outbox, dispatch and retention source exists; delivery/recovery/operation acceptance open                             | Verify claim fencing, retries, ambiguous transport outcomes and recovery using isolated fixtures and applicable operations gates.                        |
| #351, #352             | TD05, TD04       | Staging/restore and independent Beta authorization still open                                                         | Actual qualifying environment evidence and explicit owner decision; do not substitute architecture or CI evidence.                                       |
| #924, #711             | TD10, TD02       | Optional DX/generator evaluation and library adoption                                                                 | Proceed only for a concrete recurring benefit and existing tooling reuse; stop under SC01–SC08 if not justified.                                         |
| #380                   | TD08, TD01       | Maps/ADR/registry refreshed; ongoing maintenance and final owner acceptance pending                                   | Review material architecture changes, stale evidence and residual dispositions; preserve separate decision and release states.                           |

All listed issues were read back as open at review. #718, #909, #727 and #359 were read back as closed; their scoped decisions are not reopened. Retain the approved AG06 review cadence, risk-based capacity allocation and SC01–SC08 stop criteria. No global rewrite, new package, microservice or Kubernetes adoption is required to resolve documentation or conclude a bounded modular-monolith review.

### Remaining AAR dispositions

This addendum is an evidence update, not a replacement of the 100-group registry, acceptance matrix or historic status totals.

| Gate  | Updated scoped evidence / remaining condition                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AAR02 | ADR-005–011 implementation readback refreshed; exception ownership/lifecycle review remains Partial.                                                                                                     |
| AAR06 | AM03/04/07 maps source responsibilities; operation-specific ownership, invariants and transactions remain Partial.                                                                                       |
| AAR07 | Targeted public contract and guard migration verified in prior evidence; broader consumer and runtime review remains Partial (#919).                                                                     |
| AAR08 | Scoped API resolver shadow parity verified; blocking-rule migration and broader inner layers remain Partial (#920).                                                                                      |
| AAR10 | Actual consumer and source-export alignment verified; runtime/device/version acceptance remains Partial (#370).                                                                                          |
| AAR12 | Current context/container maps, AM01–AM10 index and ADR implementation readback implemented in this PR; scoped docs checks and owner review required; ongoing consistency is Continuous.                 |
| AAR13 | Exact prior merged PR workflows green; independent current main CI pending at review. Fresh applicable runtime/security/device evidence remains separate; do not claim comprehensive runtime acceptance. |
| AAR14 | Issue-backed residual inventory and review triggers recorded; owner dispositions and estimates remain pending.                                                                                           |
| AAR15 | Not accepted. Explicit owner review required after applicable evidence, CI and residual dispositions.                                                                                                    |

The next review should distinguish mandatory architecture exit evidence from independent security, Beta, staging, horizontal and optional DX gates. Check actual current issue evidence, not only open/closed status, before proposing closure. Preserve #352 NO_GO. No deployment or new release authorization, issue mutations or runtime changes in this documentation PR.

## AAR15.7 — Architecture exit evidence and residual composition cleanup

Reviewed main [dd0bf3e](https://github.com/sauron9521/ovranto/commit/dd0bf3e3cbfba12767e617817ccac4d5004e8515), following merged #1252. Both independent main [CI](https://github.com/sauron9521/ovranto/actions/runs/47099456993) and [Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47099457035) completed successfully. Local review used the clean pinned checkout on sauron-MS with unchanged locked dependencies and generated Prisma client.

### Current Core contracts and residual allowances

A targeted AST readback of 252 tracked non-test Core TypeScript files found 17 distinct cross-feature alias pairs, no computed calls and no alias deep imports outside the owning module entrypoint or public-api. Eleven public entrypoints are present. The observed runtime symbols use narrow readers, UsersAuthFacade, pure policy/projection helpers and caller-transaction outbox helpers; no broad injected cross-feature service was identified by this inventory. Type-only references are not equivalent to runtime DI edges. This is a literal source inventory, not proof of every dynamic framework dependency or operation invariant.

One module-only edge was unnecessary: ExercisesModule imported TrainerAthleteRelationshipsModule, but the four local class providers use only local repositories, PrismaService and ACCOUNT_CAPABILITIES_READER. Remove that direct module import, update the exact metadata regression and AM06 map. Relationship modules remain independently composed by their audience and legitimate consumer modules. No changes to relationship row locks, exercise visibility, persisted capability checks, HTTP contracts, schema or queries. The candidate full resolver shadow retains zero unexplained AST pairs, unresolved records and retained errors; raw classifications reduce from 70 to 68 (58 alias and ten existing metadata-test edges). The two removed literal references were the module import and its matching unit-test import. The candidate inventory has 588 files and 2584 literal pairs.

All 11 existing exact inner-layer allowance clauses remain observed across eight files. No allowance was added, widened or removed. Review ownership remains #920, with the feature owners and related security/data contracts; these are existing code-level exceptions, not newly approved waivers.

| Existing allowance group                                                                                    | Clauses | Review trigger                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Notifications: Prisma type-only query/transition projections in admin, program, review and trainer policies |       4 | Change to projection ownership, Prisma contract or event payload; verify equivalent selection and transactional behavior before migration. |
| Notifications: exact admin permissions and operator allowlist helpers                                       |       2 | RBAC/allowlist policy change or #288/#290 review; no weakening of admin authorization.                                                     |
| Notifications: Zod in inbox, settings and outbox policies                                                   |       3 | Validation boundary or event-contract change; preserve parsing and failure behavior.                                                       |
| Notifications: exact shared domain reminder/time functions                                                  |       1 | Shared domain or datetime contract change; preserve timezone semantics.                                                                    |
| Trainer Onboarding: Prisma status type in lifecycle policy                                                  |       1 | Application lifecycle/transition review; verify exhaustive status compatibility before replacement.                                        |

Retain the single-use exact import fixtures and existing inward checks. Reassess these allowances at the next material feature/contract change or architecture review, not through a blanket rewrite. Resolver remains shadow-only; the blocking gates are unchanged.

### AAR13 — Applicable local and CI verification

On the pinned main, both API typechecks, lint and all 2100 unit tests passed. After the module-only change, reran both API typechecks, lint (686 files, zero warnings/errors), API conventions/dependency guards, all 144 architecture fixtures and the full 2100 unit tests (228 files). A separate loopback-only disposable PostgreSQL 17 container received the existing migrations and seed; the real AppModule bootstrap, composition and Exercises HTTP suites passed 110/110 (16 + 73 + 21). No pre-existing local service or database was used for those E2E tests; the temporary container was removed. Full resolver shadow was rerun on the candidate. Prior AAR15.6 package/client and AAR12 documentation evidence remains applicable to the unchanged scopes. Full candidate CI, complete DB/E2E, OpenAPI generated-contract verification, device and deployed-environment tests remain independent; the local run is not a substitute.

### Owner decision boundary

The scoped modular-monolith migration now has current source, composition, guard and runtime regression evidence. Recommend stopping speculative architectural restructuring under SC01/SC06/SC07 and considering a bounded architecture acceptance review once this PR's required CI passes. The recommendation is not an owner GO. Record the reviewed merged SHA, applicable green checks, explicit scope and residual dispositions before granting any AAR15 acceptance. Do not mark all 100 registry groups complete or close #919/#920/#370 automatically. Their remaining operation, broader enforcement and cross-runtime evidence belongs to the existing owning issues.

P0 #288/#290/#293/#948/#324 retain priority; where a security or data-integrity defect affects the accepted architecture scope, resolve it before acceptance rather than classifying it away. Otherwise keep independent security, native, staging/restore, multi-instance and Beta gates separate. No production or Beta authorization; #352 stays NO_GO. Horizontal #921–923 and optional #924/#711 do not mandate a redesign merely to exit the scoped single-instance migration. Owner should choose whether to accept the bounded baseline with explicitly tracked residuals or request additional targeted evidence. No issue closure, resolver switch, new infrastructure or release permission follows from merging this PR.

## AAR15.8 — Owner acceptance candidate and product handoff

**Decision status: pending owner review.** Reviewed merged main [da80db08](https://github.com/sauron9521/ovranto/commit/da80db0879c117a9441b2be6a03bc5985e623dcf), 2026-12-03, after #1253. Its PR [CI](https://github.com/sauron9521/ovranto/actions/runs/47100724962) and [Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47100724720) passed; independent merged-main [CI](https://github.com/sauron9521/ovranto/actions/runs/47102125828) and [Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47102125844) were running at initial readback. Check their final results before any owner GO.

Fresh checks on the clean merged SHA on sauron-MS: pnpm api:contract:check rebuilt Nest, regenerated canonical OpenAPI and generated API-client types, and returned zero tracked artifact diff. API architecture conventions, dependency guard and 144/144 architecture fixtures passed. API resolver shadow reproduced 588 files, 2584 literal pairs, zero computed calls, missing source files, unresolved records and unexplained missing pairs; 68 raw classifications remain visible (58 alias and ten known metadata-test edges), zero retained violations. This complements #1253 candidate's 2100 unit and 110 isolated PostgreSQL E2E tests, #1251 package/client evidence and #1252 documentation review. No operational database or deployed service was used for the fresh checks.

### Proposed scope and mandatory decision checks

Propose accepting the existing modular-monolith implementation as the bounded baseline for product-driven development, not claiming every architecture, product or release issue is complete. Keep the existing architecture and security gates, contracts and owner-only merge. Before recording acceptance:

1. Verify green required checks on the reviewed merged code SHA and the acceptance candidate; if main changes materially, reconcile the delta or rerun affected evidence.
2. Review AAR01–14 evidence and explicitly distinguish scoped verified items from partial/continuous items. Confirm existing ABI08, selected ADR-007, Core/Naming, current public interfaces, dependency rules, shared package boundaries and runtime composition. Do not promote partial items to comprehensive acceptance.
3. Review the eleven existing exact inner-layer clauses and 68 advisory classifications with their owning issues. Retention is proposed only under the existing non-growing rules and review triggers; no new waiver or blocking resolver replacement.
4. Check current security and data-integrity issue evidence for any defect that invalidates the proposed scope. An unresolved applicable critical violation prevents acceptance. The status of an issue alone neither proves nor disproves a defect.
5. Record an explicit dated owner decision, reviewed SHA, scope, linked checks, residual dispositions and review triggers in the existing register. Merging this decision-candidate document is not the decision.

### Existing issue handoff, reviewed against current issue bodies

| Issue / scope                  | Evidence and proposed treatment                                                                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #918, SA01 inventory           | Pinned source/composition/runtime inventories, resolver evidence and ownership mapping are available. Review the bounded inventory DoD and remaining cross-tool exception scope before considering closure.                                                                   |
| #919, SA02 contracts           | Targeted reader/facade migration, exact guards, actual Core inventory and real composition evidence delivered. Review selected-pair DoD and operation-specific authorization/transaction evidence; no further broad-service rewrite without a concrete consumer.              |
| #920, SA03 guardrails          | Automatic opt-in by explicit inner directories and non-growing exact clauses implemented; fixture/source checks passed. Owner review of legacy allowances and remaining cross-tool policy scope required. Shadow promotion is a separate decision, not mandatory by symmetry. |
| #370, shared packages          | Actual consumers, manifest exports, package tests and scoped client profiles reviewed. Complete applicable native/browser/server compatibility evidence under existing owners before closure. No speculative extraction.                                                      |
| #354 and #380, epic / roadmap  | Preserve until child issue and security/product acceptance criteria actually pass. A bounded baseline decision does not complete the epic or milestone.                                                                                                                       |
| #288, #290, #293, #948, #324   | P0 security and data-integrity work retains priority; inspect owning issues and implement only verified gaps. No release waiver.                                                                                                                                              |
| #921–923, horizontal readiness | Continue independent storage, DB budget and replica evidence when required by the intended topology. Not a reason to introduce a second service for the single-instance baseline.                                                                                             |
| #351, #352, staging / Beta     | Require actual restore and deployment evidence and explicit independent owner GO. Remain NO_GO.                                                                                                                                                                               |
| #924, optional DX              | Evaluate only a concrete recurring scaffolding benefit under SC01–SC08.                                                                                                                                                                                                       |

All listed issues were open at review. No issue status, milestone, priority or owner assignment changed. No fixed implementation percentage or blanket issue closure is proposed.

### Recommended owner decision

Choose bounded acceptance only after the mandatory checks and residual review above, or retain AAR15 pending with the specific missing evidence identified. If accepted, transition to AG10 continuous governance and product-driven work: security/data-integrity first; then the approved Trainer/Athlete product and staging sequence. Keep current checks, risk-driven architecture review, debt triggers and independent release authorization. No new framework, package, architecture abstraction, microservice, Kubernetes deployment or production GO is implied.

## AAR15.9 — Owner decision record for the single-instance baseline

**Owner approved the scoped baseline on 2026-12-03, conditional on green required checks and manual merge of the decision PR.** Review baseline [`f6dd2245`](https://github.com/sauron9521/ovranto/commit/f6dd224550e6263f8403ecd95bb0ebd0e676fc35), 2026-12-03. The decision covers the modular-monolith baseline for product-driven development, including the API audience boundaries, migrated Core and naming, selected ADR-007 application boundaries, explicit workspace exports, and the currently enforced architecture checks.

### Evidence and residual dispositions

| Gates          | Evidence and proposed disposition                                                                                                                                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AAR01/03/04/05 | Retain AG01–AG10 publication, scoped ABI08 and CA09 acceptance, Core migration and scoped NM12.                                                                                                                                                                   |
| AAR02/06/07    | Use the existing ADR and ownership maps and scoped runtime/composition evidence. Keep operation-level invariants, cross-feature consumer contracts and exception lifecycle under #354, #919 and #568. Review them upon a relevant contract or transaction change. |
| AAR08/09/11    | Retain enforced API and client checks and the SA01 inventory. Carry the eleven exact inner-layer allowances and 68 advisory classifications from AAR15.7 under #918/#920 with their existing review triggers. Keep the API resolver in shadow mode.               |
| AAR10/12       | Retain scoped package export and documentation evidence. Carry browser/native/server consumer compatibility under #370. Update the architecture maps and ADR evidence when their implementation changes.                                                          |
| AAR13/14       | Use the reviewed-main and candidate CI results and the existing runtime evidence. Carry partial items and their ownership in the existing registry. Record the applicable checks and any blocking findings with the decision.                                     |

The delta after AAR15.8 includes transaction-time Trainer capability checks in #1255–#1259 and SA04–SA06 evidence in #1260–#1268. The latter adds the local avatar storage contract, pool lifecycle coverage, session revocation, auth cleanup, workout idempotency, Redis throttling and shutdown regressions. Shared object storage, representative capacity measurements and remaining separate-container workflows stay with #921–#923. The proposed single-instance scope can proceed independently of those topology-specific criteria.

Fresh local checks on the reviewed code passed API architecture conventions, dependency rules and all 144 architecture fixtures. The decision record also passed the repository documentation checks.

### Final verification and follow-up

1. Reviewed-main [CI](https://github.com/sauron9521/ovranto/actions/runs/47136848436) and [Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47136848456) both passed. The [decision-record PR #1269](https://github.com/sauron9521/ovranto/pull/1269/checks) also passed both workflows. Verify [current main CI](https://github.com/sauron9521/ovranto/actions/runs/47138949087), [current main Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47138948699) and the decision PR's required checks before merging. Reconcile material changes if the reviewed SHA moves.
2. Retain the P0 acceptance criteria under the existing issues. #288 has the new transaction-time checks and retains its permission-matrix acceptance. #290 retains Admin step-up and recovery acceptance. #293 retains privileged account-status invariants. #948 retains acceptance of the intended MFA rollout composition for deletion intake. #324 retains Android/iOS device reconciliation evidence. All five issues remain open. Any applicable critical defect found before merge blocks acceptance.
3. Carry forward the residual dispositions above. Keep #351 staging/restore and #352 Beta approval independent. The existing Beta disposition is NO_GO.

| Decision field          | Value                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Reviewed code revision  | `f6dd224550e6263f8403ecd95bb0ebd0e676fc35`                                          |
| Decision packet in main | `6c669d230ec747073122343f2dacd146e640de6b` (#1269, documentation delta)             |
| Accepted scope          | Single-instance modular-monolith architecture baseline                              |
| Owner decision          | Scoped acceptance approved, effective after required green checks and manual merge. |
| Owner and date          | Ruslan, 2026-12-03                                                                  |
| Residual work           | Existing issues and priorities above carry forward.                                 |

After the decision takes effect, use AG10 continuous governance for product-driven work and keep the listed issues open until their respective criteria are met.
