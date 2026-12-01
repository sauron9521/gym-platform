# NR012 — Athlete and Website legacy root alias retirement

Reviewed [main `48847c4f`](https://github.com/sauron9521/gym-platform/commit/48847c4fdce37f4600d10bf6761ca3d49439f052), 2026-12-01, after the [NM07 client acceptance](nm07-client-acceptance.md). This bounded follow-up retires only unused compatibility mappings in Athlete and Website. Trainer, Admin and Mobile retain their active sole app-local root aliases pending separate resolver migration.

## Resolver inventory and change

| Surface                            | Athlete                                                                               | Website                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| TypeScript                         | Remove @/*; retain @app, @features, @i18n, @shared, @widgets                          | Remove @/*; retain @app, @i18n, @shared, @widgets |
| Vitest component alias             | Remove redundant @ mapping; retain tsconfigPaths and React renderer aliases           | Same                                              |
| Vitest contract resolver           | Existing tsconfigPaths retained                                                       | Same                                              |
| Next, Playwright and shadcn config | No legacy resolver mapping; generator aliases already @shared                         | Same                                              |
| Shared ESLint restrictions         | Retain both alias spellings for downward-boundary protection and other active clients | Same                                              |

Tracked text and dependency-cruiser review found no real root-alias imports in either app. The six Athlete fixture occurrences (three temporary tsconfig paths and three private-import probes) intentionally create synthetic compatibility mappings; retain them to protect negative boundary tests. Root tooling fixtures also remain synthetic. No application source, route, public export, package manifest, dependency, CSS, framework convention or runtime identifier changed.

## Enforcement and parity

The existing [required client gate](../../../scripts/client-boundaries.mjs) now rejects the original parsed module specifier @ or @/... for Athlete and Website, independently of resolution. This is a scoped extension of the existing graph inspection, not a new source scanner. It prevents bypass by reintroducing the old path configuration. Existing unresolved, private-boundary, cycle, layer and peer ratchet checks remain unchanged.

The [seven new tooling tests](../../../scripts/client-alias-retirement.test.mjs) cover actual TypeScript paths and canonical/retired resolution, Vitest component and contract configuration, shadcn alias configuration, both web resolver profiles with deliberately restored compatibility mapping (value, type-only and literal dynamic imports), and unchanged sole aliases for Trainer/Admin/Mobile. Existing negative ESLint and slice fixtures remain intact.

Fresh before/after dependency records match exactly by source, original module, resolved target, dependency types, circular flag and unresolved flag.

| App     | Server records before / after | Browser records before / after |
| ------- | ----------------------------: | -----------------------------: |
| Athlete |                     824 / 824 |                      824 / 824 |
| Website |                     158 / 158 |                      158 / 158 |

No resolver graph errors in any of the four profiles. Full client gate covers ten profiles. Fresh local verification passed: 411 Athlete and 84 Website tests, 558 root tooling tests (including seven new fixtures), both apps' lint/typecheck/production build, documentation, existing workspace import gate and all ten client profiles. No fresh local browser E2E or bundle-size comparison was performed. Scoped retirement is pending required CI and owner merge; no global NR012 acceptance is claimed. Existing issues #1006, #370 and #920 retain ownership; no duplicate issues or closure.

The remaining aliases are in real use (NM07 inventory: Trainer 37, Admin 30, Mobile 246 static import/export records). Any migration must add only existing layer aliases, preserve Metro, Next, Vitest, generator and lint parity, and migrate real consumers before retiring the old resolver. Do not remove those mappings speculatively. Proceed to read-only NM08 REST/OpenAPI/Prisma naming assessment without claiming the remaining NR012 work complete.
