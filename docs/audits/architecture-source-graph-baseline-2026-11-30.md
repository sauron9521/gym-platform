# Architecture source graph baseline — 2026-11-30 (SA01b)

Reviewed main: [d2bd80d](https://github.com/sauron9521/gym-platform/commit/d2bd80d510794d38656a37425f7ea68cba89dd1e). Owner: [#918](https://github.com/sauron9521/gym-platform/issues/918). Follow-up to [SA01a](architecture-composition-baseline-2026-11-30.md) and the [approved architecture strategy](../product-strategy/architecture-governance-strategy-v1.md). Local isolated worktree, frozen offline install, Node 24.22.3, pnpm 12.18.0, dependency-cruiser 18.9.0. No runtime changes or new tooling.

## Existing dependency-cruiser graph

Executed the existing configuration with JSON output and the same include scope as architecture:cruise.

| Metric                      | Count |
| --------------------------- | ----: |
| Cruised source modules      |  1039 |
| Dependency records          |  1579 |
| Explicit type-only records  |   229 |
| Other dependency records    |  1350 |
| Rule violations             |     0 |
| Retained unresolved records |     0 |
| Circular-marked records     |     2 |

The two circular-marked records refer to a single mixed cycle between apps/mobile/src/features/auth/model/auth-context.tsx and use-auth-lifecycle.ts. The return edge is type-only; this is not evidence of a runtime evaluation cycle. Review with the existing frontend boundary owner #1006 and N10; do not add a new gate or change the mobile files in this slice.

Scope counts: Admin 23, API 587, Athlete 169, Landing 52, Mobile 149, Trainer 36, api-client 2, datetime 2, design-tokens 2, domain 2, i18n 8 and ui-web 7. The configured include-only filter retains workspace source targets, not every original import. In particular, the graph output omitted the extensionless #src/core imports in WorkoutsService that the API AST parser observed. Zero retained unresolved edges therefore does not prove complete resolution. Keep the existing separate workspace and API AST guards authoritative. External dependencies, generated files, entrypoints outside src, and runtime behavior are outside the graph's coverage.

## API Core source inventory

Used the existing TypeScript AST parser on tracked, non-test TypeScript source under apps/api/src/core, excluding declarations. Resolve tracked local relative and #src targets with the existing guard's source conventions (exact path, .js to .ts, extensionless .ts and index.ts). Count parser records, not unique symbols or runtime calls. Value records include module composition, re-exports and value-capable imports. Explicit type-only records are separate. This is not an execution trace or a complete dependency-injection graph.

251 source files, 1002 parsed import/re-export/type-query records, 45 cross-feature records (38 value-capable and 7 type-only), 17 directed feature pairs. No unresolved relative/#src records or computed import records were observed in that scoped parser result.

| From               | To               | Value | Type-only |
| ------------------ | ---------------- | ----: | --------: |
| auth               | users            |     7 |         4 |
| auth               | notifications    |     1 |         0 |
| exercises          | trainer-athletes |     1 |         0 |
| exercises          | users            |     2 |         0 |
| trainer-athletes   | notifications    |     2 |         0 |
| trainer-athletes   | users            |     4 |         0 |
| trainer-athletes   | exercises        |     0 |         1 |
| trainer-onboarding | notifications    |     2 |         0 |
| training-programs  | notifications    |     1 |         0 |
| training-programs  | users            |     4 |         0 |
| training-programs  | trainer-athletes |     2 |         0 |
| training-programs  | exercises        |     2 |         0 |
| workout-analytics  | workouts         |     1 |         1 |
| workout-analytics  | users            |     2 |         0 |
| workouts           | exercises        |     3 |         1 |
| workouts           | users            |     2 |         0 |
| workouts           | trainer-athletes |     2 |         0 |

The projected feature graph has a mixed type/value cycle between exercises and trainer-athletes. A feature-level projection is not a file-level cycle proof. The value-only projected graph is acyclic. Keep the distinct Nest composition, source and type-only graphs separate; SA01a's 11 composition edges are not the same metric as the 17 feature pairs here.

## Public API and inner-layer candidates

11 resolved cross-feature records target a file other than public-api.ts or a feature module entrypoint. Of these, 4 are explicit type-only and 7 are value-capable. Auth contributes 10 (6 value, 4 type-only); Workouts contributes one value import. These are migration candidates under #919/N10 rather than new violations of existing allowlists.

- Auth email-verification and password-reset mailers, admin-session-auth, jwt-auth and session-auth providers, and credentials service import the UsersAuthFacade via its service path.
- Auth credential-user mapper, jwt-auth and session-auth providers, and credentials service import user-payload.types directly as type-only records.
- WorkoutsService imports UsersService via its service path; select actual operations and preserve provider identity before narrowing.

All 11 public-api.ts files exist. Re-export declaration counts (not exported symbol counts): account-deletion-requests 2, auth 10, body-measurements 4, exercises 10, notifications 10, trainer-athletes 8, trainer-onboarding 5, training-programs 18, users 17, workout-analytics 4, workouts 9. Do not infer API size or unused exports from declaration counts alone.

Observed non-test application/domain files: notifications 10, trainer-athletes 4, trainer-onboarding 1, training-programs 9 and workouts 4. The existing opt-in set is trainer-athletes, training-programs and workouts. Review notifications and trainer-onboarding under #920; a directory count does not establish a violation. Preserve fixture-based enforcement and audited exceptions.

## Reproduction and verification

From the pinned checkout after frozen install:

```bash
pnpm exec depcruise --config .dependency-cruiser.cjs --include-only '^(apps|packages|tooling)/[^/]+/src/' --output-type json apps packages tooling
pnpm --filter @gym/api architecture:check
pnpm --filter @gym/api architecture:deps
pnpm architecture:cruise:boundaries
pnpm --filter @gym/api test:architecture
```

The JSON command exited zero. API architecture and dependency checks and workspace named/relative import guard passed. Architecture tests: 115/115 (10 parser, 24 structural, 81 feature-dependency tests).

For the Core inventory, enumerate tracked files with git ls-files and apply parseModuleImports from apps/api/scripts/import-parser.mjs as in the [NM01 inventory](../architecture/naming/inventory-2026-11-30.md). Retain Core source paths ending in .ts, excluding .d.ts, test/tests/**tests**/**mocks** directories and .test/.spec files. Resolve only tracked paths using the conventions above; group records with different source/target feature segments by pair and typeOnly. Keep distinct record and pair counts. No new maintained scanner is required.

SA01 remains open for the complete exception inventory, process-local state and external-resource inventory, resolution coverage and cumulative evidence. No full runtime, database or multi-instance tests performed; #923 and release gates remain independent. No new issues, enforcement changes, dependency installs beyond the frozen checkout or release GO.
