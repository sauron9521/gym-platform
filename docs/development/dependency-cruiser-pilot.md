# Workspace import boundaries: dependency-cruiser

Workspace source imports are enforced by dependency-cruiser's parsed JSON graph
in the **required** CI `Tooling contracts / Vitest Node 24` job. The former
regex-based source scanner has been removed from
`scripts/check-workspace-boundaries.mjs`; that script remains responsible for
manifest-based invariants and dependency-cycle checks.

## Required checks

- `pnpm test:tooling`: validates the workspace manifest checker, graph
  regression fixtures, CI configuration and other repository contracts.
- `pnpm architecture:cruise:boundaries`: loads a dependency-cruiser graph
  **once**, then rejects exact named application package imports and relative
  cross-workspace imports, including paths whose destination does not resolve.
- `node scripts/check-workspace-boundaries.mjs`: combines manifest checks and
  the parsed source graph for direct CLI use. Its exported
  `checkWorkspaceBoundaries(root)` checks **manifests only**, without source
  parsing. Do not confuse the exported function with the full CLI check.

The existing API architecture and NestJS provider/DI checks remain separate
required gates. No new dependency or CI job name is needed for this cutover.

## Standalone diagnostic commands

- `pnpm architecture:cruise:named`: inspect exact named application imports.
- `pnpm architecture:cruise:relative`: inspect relative workspace imports.
- `pnpm architecture:cruise`: dependency-cruiser's declarative rules for
  resolved cross-app, package and API feature dependencies.
- The on-demand Tooling audit workflow runs only the combined
  `architecture:cruise:boundaries` command for both named and relative
  imports and the resolved declarative-rule errors. When any resolved rule is
  violated, the command formats the **same JSON graph** with dependency-cruiser's
  native `depcruise-fmt -T err-long` reporter. It does not perform another
  source scan. Knip and the Turborepo dry run remain unchanged.
  `architecture:cruise`, `architecture:cruise:named` and
  `architecture:cruise:relative` are still available for local diagnosis.

The combined gate is authoritative for workspace source imports. Standalone
diagnostics are not a substitute for that required gate.

## Covered source and syntax

The graph includes workspace `src/` files under `apps/`, `packages/` and
`tooling/`, including `*.spec.ts`, `*.test.ts` and nested `test`,
`tests` and `e2e` directories. `node_modules`, `.next`, `.expo`, build
outputs, coverage and generated directories are excluded.

The required graph scanner reads literal import specifiers rather than
resolved destination paths alone. Regression fixtures cover unresolved
cross-workspace relative imports from:

- Static and side-effect imports, named/star re-exports
- Literal dynamic `import()` and CommonJS `require()`
- TypeScript `import type`, `export type` and TSX type-only imports
- Test files and test source directories
- Application package imports from those syntax forms

The old regex scanner reported false positives on import-like text inside
comments and strings. The graph scanner parses real dependencies instead.

## Checks retained in the manifest guard

`checkWorkspaceBoundaries(root)` still detects missing or duplicate workspace
package names, direct manifest dependencies on application workspaces across
dependency categories, and cycles between shared `packages/` and `tooling/`
workspaces. The manifest tests still run in required CI.

Other architecture checks, including NestJS DI/provider registration and
computed dynamic-import policy checks, remain independent. Nonliteral or
runtime-computed paths are not asserted as complete static graph coverage:
maintain their dedicated guards and review them before broadening this policy.

## Why the source scanner was retired

PRs #691–#697 introduced parsed import analysis, added coverage for unresolved
targets and test source files, promoted the combined graph to required CI, and
verified common syntax forms. This cutover removes only the now-duplicated
legacy relative-import regex and file walker. Manifest and dependency-cycle
checks stay in place.

Tests now prove that the **required graph** rejects invalid literal imports
instead of expecting a second regex implementation to reject them. Do not
reintroduce a duplicate source-text parser when a graph regression or rule
needs adjustment.

## SA03b — API resolver shadow (#920)

On reviewed main `1fea2364d7d0ba45ac09b74035f08ff5e02e80f9`, run the
opt-in diagnostic from the repository root after the frozen install and
Prisma generation:

```sh
node scripts/dependency-cruiser-api-shadow.mjs
```

The shadow compares two graph runs over the same `apps/api/src` entry root.
The candidate extends the existing configuration only with the API tsconfig;
the required workspace configuration and gate remain unchanged. Findings are
reported as JSON without turning diagnostics into a blocking gate. Execution
errors still fail the command.

| Metric                         | Baseline | Candidate |
| ------------------------------ | -------: | --------: |
| Resolved API source modules    |      588 |       588 |
| All graph modules              |      690 |       607 |
| Dependency records             |     2285 |      2159 |
| Unresolved dependency records  |      620 |        14 |
| Core-origin Core-alias records |       71 |        71 |
| Unresolved Core-alias records  |       71 |         0 |
| Raw rule errors                |        0 |        77 |

The resolved API source module sets match. Whole graph counts differ due to
resolution and graph deduplication; they are not source coverage percentages.
The remaining 14 unresolved records reference the existing @gym/domain and
@gym/datetime workspace package names. Do not claim full resolver coverage.

The diagnostic retains every raw violation except two explicitly classified
categories: 67 alias records incorrectly matched by the relative-feature
rule and 10 existing endpoint metadata test edges in
`apps/api/src/common/rate-limit/endpoint-policies.spec.ts`. The latter require
the exact source, original alias and resolved controller target; they are not
a general test exemption. Original-specifier checking separately detects
cross-feature relative imports, including unresolved targets. On this
baseline there are zero retained violations and zero such relative findings.
Alias classification does not authorize private feature imports: the
existing API AST gate still owns that policy and provider checks.

The real Dependency Cruiser fixture proves that resolved aliases, relative
imports (including missing targets), new test edges, runtime inward imports,
private feature imports, cross-audience imports and database imports remain
distinguishable. The existing required workspace gate and fixtures stay
authoritative. Do not substitute this API-only diagnostic for the monorepo
gate. Promotion requires a separate owner review, workspace resolution parity,
negative-fixture evidence and reconciliation with the naming migration NM05.
No resolver promotion, runtime changes, new dependency or release approval
in SA03b.

## SA03c — workspace exports in API resolver shadow (#920)

On reviewed main `f58c99f02585fa4595d0481075286aa22e1b8438`, the
remaining 14 unresolved records in SA03b came from the two installed
workspace packages using manifest exports. The shadow config now enables
Dependency Cruiser's enhanced resolver exportsFields and native ESM
conditions (import, node, default). No hard-coded workspace alias map,
package manifest edits or runtime resolution changes are needed.

| Metric                          | SA03b candidate | SA03c candidate |
| ------------------------------- | --------------: | --------------: |
| Resolved API source modules     |             588 |             588 |
| All graph modules               |             607 |             620 |
| Dependency records              |            2159 |            2173 |
| Unresolved records              |              14 |               0 |
| Unresolved Core-alias records   |               0 |               0 |
| Raw rule errors                 |              77 |              77 |
| Retained shadow violations      |               0 |               0 |
| Cross-feature relative findings |               0 |               0 |

The required baseline graph remains unchanged (620 unresolved records in
the API-root comparison). The shadow source sets are equal. The new
report exposes the actual unresolved records and resolved workspace
records, rather than counts alone: 14 API-to-workspace records plus one
Domain-to-Datetime record, resolving through the public index.js exports.
The added fixture uses a real workspace package link with conditional
exports. It proves that a public import resolves to its runtime entry,
an unexported private subpath remains unresolved, and a cross-workspace
relative import is still classified as a forbidden edge. The earlier
negative fixture remains in place.

This is observed zero unresolved records for this pinned API-root graph,
not full monorepo coverage or semantic validation of every import.
The ESM conditions represent runtime entries rather than declaration
resolution, and the graph still excludes generated directories and stops
at node_modules. Unresolved records are advisory, not a new blocking
rule. Keep the existing TypeScript and architecture guards authoritative.
Promotion requires separate review of workspace-wide resolver and
original-specifier rule parity, including other app/runtime profiles and
naming migration. Do not enable the API-specific config in required CI.
