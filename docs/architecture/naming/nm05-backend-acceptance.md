# NM05.4 — Backend naming acceptance

Reviewed main: [2d6306fc](https://github.com/sauron9521/gym-platform/commit/2d6306fc0e6f541a57866fcb74089f448c759603), 2026-11-30. Scope: N03 / NM05.0–NM05.3, not all N01–N10. Technical acceptance recommended for this scope, subject to required CI and manual owner merge of the acceptance PR. This record does not authorize release, Beta, external identifier migration, or closure of broader architecture issues.

## Delivered slices

| Stage                                  | Merged PR                                                     | Main revision | CI                                                                          | Web integration E2E                                                         |
| -------------------------------------- | ------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| NM05.0 — interfaces and aliases        | [#1108](https://github.com/sauron9521/gym-platform/pull/1108) | `f8b6db56`    | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46497350584) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46497350587) |
| NM05.1 — Authentication                | [#1109](https://github.com/sauron9521/gym-platform/pull/1109) | `cc43d554`    | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46499867873) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46499867913) |
| NM05.2 — Accounts                      | [#1110](https://github.com/sauron9521/gym-platform/pull/1110) | `16abc7eb`    | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46504334427) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46504334448) |
| NM05.3 — Trainer–Athlete Relationships | [#1111](https://github.com/sauron9521/gym-platform/pull/1111) | `2d6306fc`    | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46507312570) | [PASS](https://github.com/sauron9521/gym-platform/actions/runs/46507312550) |

All four merges and both workflows for each exact PR head were verified through GitHub. Open #1107 and #1053 cover separate mobile and infrastructure decisions, respectively; no overlapping naming PR was found.

## Current topology and compatibility

- All 11 Core features have matching directory/module filename and exported Nest class, a `public-api.ts` and an audience ownership manifest. The three renamed classes are `AuthenticationModule`, `AccountsModule` and `TrainerAthleteRelationshipsModule`.
- Five audience roots plus 22 leaf modules and 34 product controllers remain in `src/interfaces`. The historical `src/api`, `src/modules` and three old Core/audience feature directory names are absent from tracked API source. Structural and dependency guards pass; prior [ABI08 acceptance](../adr-010-abi08-final-acceptance.md) remains authoritative for composition and ownership.
- Exact old source path and old module identifier searches in `apps/api/src` and `apps/api/test` returned no matches. Synthetic coverage and CI selector fixtures still use some old example paths; these are not runtime imports. Historical relocation-map keys and pinned historical ADR evidence must remain.
- Cumulative comparison against [7b5bad19](https://github.com/sauron9521/gym-platform/commit/7b5bad19), immediately before NM05.0, shows no tracked changes to the canonical OpenAPI JSON, generated client schema, `apps/api/prisma` or `pnpm-lock.yaml`. OpenAPI blob `502a97f9b8b29dd357c4158d30615eb7980f2d64`, client blob `e07cb948185e28bd30a9d9e49106c63cf5e5fec0`. Existing routes, operation IDs, Prisma models and persisted identifiers are not renamed. Individual slice CI supplies runtime regression evidence; the acceptance record itself does not introduce runtime changes.

## Fresh local verification

Isolated worktree from the reviewed main, Node 24.22.3 and pnpm 12.18.0, frozen offline install for the API dependency closure and root tools. Prisma generation and E2E typecheck passed. No personal checkout changes or active database operations.

| Verification                                     | Result                                                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| API `architecture:check` and `architecture:deps` | PASS                                                                                                                  |
| API `test:architecture`                          | 125/125                                                                                                               |
| API `test:contracts`                             | 12/12                                                                                                                 |
| Root readiness and resolver-shadow tooling tests | 11/11                                                                                                                 |
| API `db:generate` and `typecheck:e2e`            | PASS                                                                                                                  |
| Existing resolver shadow                         | 2,594 candidate records; 0 unresolved; 0 source-set differences in either direction; 0 missing source/specifier pairs |
| Existing resolver shadow classification          | 77 raw findings: 67 alias misclassifications, 10 existing test edges, 0 retained and 0 relative violations            |

The shadow remains diagnostic, not a replacement enforcement gate. The full API unit/E2E runtime suites and independent OpenAPI regeneration were not rerun for this evidence-only review; their prior slice CI and tracked contract parity are separate evidence. No claim of exhaustive security or runtime certification.

Reproduce the tracked comparison and local checks from the pinned revision:

```bash
git diff --exit-code 7b5bad19..HEAD -- apps/api/openapi/openapi.json packages/api-client/src/generated/schema.d.ts apps/api/prisma pnpm-lock.yaml
pnpm --filter @ovranto/api db:generate
pnpm --filter @ovranto/api typecheck:e2e
pnpm --filter @ovranto/api architecture:check
pnpm --filter @ovranto/api architecture:deps
pnpm --filter @ovranto/api test:architecture
pnpm --filter @ovranto/api test:contracts
pnpm test:tooling scripts/api-migration-readiness.test.mjs scripts/dependency-cruiser-api-shadow.test.mjs
node scripts/dependency-cruiser-api-shadow.mjs
```

## Acceptance boundaries and NM06 handoff

| Criterion                                                        | Disposition                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| NA04 — Core module and interface names                           | Technical PASS for NM05; owner acceptance pending                         |
| NA07 / NA08 — API and DB compatibility                           | Tracked parity across NM05; no external changes authorized                |
| NA09 / NA10 — Existing guardrails and CI                         | Existing checks retained; shadow diagnostic; acceptance PR checks pending |
| NA11 — Canonical client generation                               | Tracked parity and slice CI; full final acceptance remains NM12           |
| NA05 / NA13 — Internal names, imports, barrels and documentation | Partial; NM06 and later acceptance remain open                            |

NM06 should start with a small consumer audit of the four authentication internal wildcard barrels (`mailers`, `providers`, `services`, `stores`) and the Shared authentication controller barrel. The infrastructure database barrel has different ownership and should be assessed separately. All six source `index.ts` files still use wildcard re-exports. Preserve the 11 explicit Core contracts; inspect actual consumers before changing exports or DI. The `#src/` compatibility alias remains in use (139 tracked source files contain the string); alias migration must preserve resolution parity, with no blanket replacement. Existing `UsersService`, `TrainerAthletesService`, controller/DTO names and the deliberate `User` and `Profile` terms are not NM05 failures; semantic naming and narrowed contracts require risk-based review. Historical ADR terminology and test fixture names should not be rewritten indiscriminately.

Reuse [#354](https://github.com/sauron9521/gym-platform/issues/354), [#380](https://github.com/sauron9521/gym-platform/issues/380), [#919](https://github.com/sauron9521/gym-platform/issues/919) and [#920](https://github.com/sauron9521/gym-platform/issues/920), all verified open. No issue or milestone closure, new enforcement rule, or separate migration roadmap is proposed by this record. Continue with one independently reviewable NM06 slice after manual merge.
