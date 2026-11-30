# Architecture baseline acceptance — 2026-11-30 (SA01e)

Reviewed main: [3fe02cc7](https://github.com/sauron9521/gym-platform/commit/3fe02cc7f9823efd17d1b23942fc782624848b17). Owner: [#918](https://github.com/sauron9521/gym-platform/issues/918), parent #354, roadmap #380. Scope: accept the reproducible, bounded architecture dependency and scalability baseline, not a fully resolved graph, architecture-wide acceptance or horizontal readiness. Final disposition requires owner review and merge of this record.

## Evidence reconciliation

| Slice                                                                             | Merged PR                                                     | CI                                                                          | Web integration E2E                                                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [SA01a — Composition](architecture-composition-baseline-2026-11-30.md)            | [#1091](https://github.com/sauron9521/gym-platform/pull/1091) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46392960253) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46392960292) |
| [SA01b — Source graph](architecture-source-graph-baseline-2026-11-30.md)          | [#1092](https://github.com/sauron9521/gym-platform/pull/1092) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46422593161) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46422593132) |
| [SA01c — Runtime inventory](architecture-runtime-inventory-2026-11-30.md)         | [#1093](https://github.com/sauron9521/gym-platform/pull/1093) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46423838909) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46423838925) |
| [SA01d — Policy reconciliation](architecture-policy-reconciliation-2026-11-30.md) | [#1094](https://github.com/sauron9521/gym-platform/pull/1094) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46424734040) | [Pass](https://github.com/sauron9521/gym-platform/actions/runs/46424733958) |

Verified locally with git diff --name-status from 64696dcace753034a101039fd79a52ef665ee908 through the reviewed main: four audit reports added and the audit index modified; no source, manifest, lockfile, configuration or infrastructure changes. Consequently, the earlier pinned static observations remain applicable to the unchanged tracked source. The exact graph outputs still depend on install/generation state and tool configuration. Prior green workflows refer to their exact PR heads and selected check scopes, not new runtime acceptance at this SHA.

## Consolidated baseline

| Evidence scope             | Observed baseline                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Nest composition           | 11 business modules, 11 public entrypoints, 22 audience leaf imports, 11 direct business-module edges; no cycle in that bounded graph       |
| Canonical OpenAPI readback | 95 paths, 117 operations, 117 unique operation IDs                                                                                          |
| Filtered source graph      | 1039 modules, 1579 records, 229 explicit type-only records; zero retained rule violations                                                   |
| Combined workspace graph   | 1918 modules, 5811 records, 1590 unresolved records; zero current graph/named/relative findings                                             |
| Non-test Core AST          | 251 files, 1002 records, 45 cross-feature records (38 value-capable, 7 type-only), 17 feature pairs                                         |
| Core entrypoint transition | 11 non-entrypoint cross-feature records: 10 Auth-to-Users, 1 Workouts-to-Users                                                              |
| Inner layers               | Three opted-in features; notifications and trainer-onboarding also have observed inner-layer files                                          |
| Scheduler                  | Five Cron jobs; four use PostgreSQL coordination for mutating work; avatar cleanup has no explicit distributed lock                         |
| External resources         | Prisma pool default 10 per process; dedicated auth lock connection; Redis-conditional distributed throttling; local avatar filesystem; SMTP |
| Tool coverage              | 71 unresolved Core-origin aliases in combined graph; API-only resolver experiment resolves them but produces 81 rule records                |

Do not combine these graph counts into a single health score or treat unresolved references as application failures. The 81 candidate resolver findings comprise 71 alias misclassifications and 10 endpoint-policy test imports, not 81 proven runtime defects. The mixed Mobile auth cycle and mixed Core feature projection contain type-only edges; no runtime cycle is established by those observations.

## Issue #918 acceptance matrix

| Required baseline dimension                        | Disposition                                                                                                                                   |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Pinned source and repeatable commands              | Recorded in each slice; unchanged source confirmed across four merges                                                                         |
| Runtime-capable and type-only dependency inventory | Recorded for non-test Core, plus filtered and combined graph counts; resolution limits explicitly retained                                    |
| Public exports and deep imports                    | All 11 public entrypoints, re-export declaration counts and 11 concrete deep records; symbol-level consumer/contract review remains #919/#370 |
| DI composition and inner-layer coverage            | Bounded Nest composition and opt-in inventory; existing AST checks pass                                                                       |
| Explicit allowances and exceptions                 | Observed feature rules, graph exclusions, lint and Knip configuration classified; no new waivers or claim of universal exception discovery    |
| Process-local state and resource inventory         | Source-level candidates, five scheduled jobs, database, Redis, filesystem, SMTP and lifecycle recorded                                        |
| Multi-instance readiness                           | Gaps identified and routed to #921/#922/#923; actual two-instance acceptance not performed                                                    |
| Concrete findings, owners, sequence                | Existing owner issues and proposed independently reviewable slices below                                                                      |
| Tests versus unverified runtime                    | Prior CI links, current local guards and test results separated from unverified deployment behavior                                           |
| No duplicate implementation or new scanner         | Documentation-only series, existing tooling retained                                                                                          |

Recommend acceptance of the bounded SA01 inventory on successful CI and manual owner merge. Keep #918 open until the owner accepts the documented resolution/coverage limitations and reviews the final PR. Do not label the graph fully resolved or close the issue automatically. If a broader resolved graph or exhaustive cross-tool exception registry is required for acceptance, keep that residual scope open rather than claiming completion. Follow-on resolver, consumer and runtime evidence belongs to the existing owners; no new parallel epic or gate.

## Proposed implementation order

Risk labels below are qualitative review priorities within architecture work, not changes to GitHub priority or incident severity. Existing P0/security and Beta work takes precedence. Re-pin main and review open PRs before every slice.

1. **#919 / SA02a — Workouts-to-Users contract (high authorization sensitivity).** WorkoutsService currently imports UsersService directly and uses findMyCapabilities and findMyCapabilitiesForWrite only: five read checks and three transaction-scoped write checks. Its unit fixture also imports the broad service. The Users public API already exports UsersService; merely changing the import path would not narrow the contract. Select an explicit narrow injected capability contract backed by the existing behavior, preserve the caller's transaction, authorization order, exceptions and provider identity. Add positive/negative boundary and DI fixtures and relevant real PostgreSQL integration evidence. One pair only, no HTTP or Prisma schema change.
2. **#919 / SA02 follow-ups — Auth-to-Users (high security sensitivity).** Ten observed non-entrypoint records reference the existing UsersAuthFacade and payload types. Review actual exports and callers separately, keep credential/session authorization parity. Do not combine with the first pair or rename modules.
3. **#920 / SA03 — Inner-layer adoption (guard coverage).** Review notifications and trainer-onboarding, use existing AST fixtures and explicit incremental adoption. Keep exceptions owned and reviewed; avoid empty architecture layers.
4. **#920 / NM05 — Resolver parity (guard coverage).** Address SA01d's alias and test classification evidence in a separate shadow slice; preserve current checks until equivalent negative/positive coverage is demonstrated. Do not change runtime alias semantics or enable the candidate resolver blindly.
5. **#370 and #1006 — Consumer/public API and frontend boundaries (maintainability).** Reuse ADR-006, N10, NM01–NM12 and existing frontend roadmap. Review the mixed type-only Mobile auth cycle, runtime profiles and actual consumers before extraction or export removal. Knip candidates stay advisory under #711.
6. **#921 / SA04, #922 / SA05 — Storage and connection budget (horizontal readiness).** Start with a narrow local storage contract, not a provider purchase; verify the already implemented pool and aggregate budget rather than reimplement it. Coordinate #351 restore evidence.
7. **#923 / SA06 — Two-replica test evidence (horizontal readiness).** Use isolated shared test PostgreSQL/Redis and storage fixtures when available. Verify sessions, revocation, rate limits, concurrent writes, jobs, recovery and shutdown. No production deployment. This work is independent of scoped architecture acceptance and is not a new Beta gate.
8. **#924 / SA07 — Scaffolding (optional DX).** Evaluate existing tools only after boundary decisions and fixtures stabilize; no mandatory generator adoption.

All follow-ups remain in existing Issues. Do not schedule all slices automatically. Naming migration remains independently owned under NM01–NM12, and current #1053 infrastructure PR is outside this audit scope.

## Final local checks and governance

Fresh isolated worktree, frozen offline installation. Workspace combined boundaries, API structural and dependency checks and 115 architecture fixture tests passed at the reviewed SHA. Documentation checks and formatting are required on the acceptance branch. No runtime load, database writes, production configuration or replica tests were performed.

This baseline supplies evidence for AAR11 of the [Architecture Governance Strategy](../product-strategy/architecture-governance-strategy-v1.md), not final AAR15 acceptance. Earlier ABI08 and Core decisions remain accepted in their recorded scope. Remaining architecture groups, naming implementation, product/security gates and release decisions retain their own owners and evidence. No implementation, exception, provider purchase, release or automatic issue closure is authorized by this report.
