# AAR15.2a — Narrow Analytics account contract and boundary reconciliation

Reviewed main [c29222c6](https://github.com/sauron9521/ovranto/commit/c29222c618e903698ddc9868b149dc495cd11e67), 2026-12-02, after #1213. Scope: one #919 consumer/provider pair, corresponding #920 regression enforcement, and bounded #370 consumer readback. This is not a blanket AAR06–AAR10 acceptance or authorization to deploy.

## Chosen pair

Workout Analytics formerly injected the broad UsersService but all four methods used only getAccountCapabilities(actor.id). Reuse the existing ACCOUNT_CAPABILITIES_READER token and narrow its consumer type to Pick<AccountCapabilitiesReader, 'getAccountCapabilities'>. AccountsModule already exports the token as useExisting: UsersService; Analytics already imports AccountsModule. No duplicate provider or new facade. Keep the same authoritative database read, assertWorkoutAthlete policy, actor scope, error order, time windows, repository and SQL. No change to HTTP contracts, data model or transactions.

The existing AST feature guard now covers the Analytics-to-Accounts pair as well as the prior Workouts pair. For Analytics, runtime public-api imports must be named imports of the existing token alone; deep/relative imports, broad runtime service imports, namespace/default/dynamic imports and re-exports fail. Type-only public contracts remain permitted. Token value imports require the AccountsModule import and owner token export. Existing Workouts/Auth rules, legacy allowances and client peer ratchet are unchanged. The guard does not prove every possible runtime DI expression; actual Nest composition and HTTP tests remain required.

## Shared package consumer reconciliation

Current tracked source import readback (literal from imports in app/package src, plus CSS imports) confirms actual consumers for all six shared packages. This complements, not replaces, the declared consumer matrix in [ADR-006](../architecture/adr-006-shared-package-boundaries.md).

| Package       | Observed consumers                                                            |
| ------------- | ----------------------------------------------------------------------------- |
| api-client    | Admin, Athlete, Mobile, Trainer                                               |
| datetime      | API, Athlete, Mobile, Trainer, domain                                         |
| domain        | API, Athlete, Mobile                                                          |
| i18n          | Admin, Athlete, Mobile, Trainer, Website (including approved public subpaths) |
| design-tokens | Admin, Athlete, Trainer, Website CSS; Mobile ovranto-native                   |
| ui-web        | Admin, Athlete, Trainer, Website (including Athlete utils)                    |

All six have multiple real source consumers. The required workspace named/relative graph check passed. This lexical inventory is not a full import-kind or runtime-compatibility inventory. Do not add a duplicate package or extract code merely for symmetry; keep #370 open for independent runtime/public-surface review.

## Verification and residuals

- API structural and dependency checks passed; 131 architecture fixture tests passed, including two new Analytics guard fixtures.
- All 27 existing Core Analytics unit/contract tests passed, including stale admin-session denial before repository access.
- Fresh isolated PostgreSQL 17 container with dedicated database ending _test: all existing migrations applied; 73 Nest composition tests and nine Analytics HTTP/PostgreSQL tests passed. The disposable container was removed by its scoped cleanup; no existing database was used.
- API e2e typecheck and workspace boundary check passed. Required CI remains independent.
- Other broad Accounts consumers in Exercises, Trainer Relationships/Dashboard and Training Programs remain candidate #919 pairs, not proven policy violations. Review actual methods and write-transaction ownership separately, rather than applying mechanical global replacements.
- API shadow classification parity, broader inner-layer coverage and full shared package runtime evidence remain open under #920/#370. Keep existing enforced guards, no new exception or dependency. No issue closure, release, production or Beta GO.

Next AAR15.2b: inspect remaining Accounts consumer/provider pairs and current public contract/DI evidence, prioritize actual risk, and choose another bounded slice only if justified. [AAR15.1](architecture-governance-acceptance-reconciliation-2026-12-02.md) remains the historical registry baseline.

## AAR15.2b — Exercises-to-Accounts

Reviewed main [16703767](https://github.com/sauron9521/ovranto/commit/16703767eee3d7880cda0f81bcb1c3d93c444f3f), after merged #1214. All non-skipped checks of #1214 passed. Independent main checks were pending when work began.

Exercises uses only getAccountCapabilities, getAccountCapabilitiesForWrite and hasTrainerCapability. Preserve all three methods and their distinct failure semantics: a missing account is denied by the boolean trainer check, while the required snapshot readers throw NotFoundException. The type-only AccountCapabilityChecks contract extends the existing two-operation AccountCapabilitiesReader without widening the latter or changing existing callers. The existing ACCOUNT_CAPABILITIES_READER token remains bound via useExisting: UsersService; no new provider, duplicate reads, copied authorization policy or transaction changes.

The feature guard extends the same named-token restrictions to Exercises, including rejected namespace/default/dynamic imports, deep paths, re-exports, missing AccountsModule imports and missing token exports. Workouts and Analytics retain their existing contracts. No new exception.

Local verification: 133 architecture tests and 244 targeted unit/contract tests passed; API e2e typecheck passed; OpenAPI/client regeneration produced zero diff. The first disposable PostgreSQL run omitted the normal CI taxonomy seed: five HTTP tests failed (exercise creation and four dependent operations), while 99 passed. A fresh disposable PostgreSQL 17 database with migrations and the normal seed passed all 104 tests across six suites (21 exercise HTTP, 10 integration and 73 composition tests), including transaction-scoped revocation checks. Both disposable containers were removed by scoped cleanup; no existing database was used. The pg concurrent-query deprecation warning is unrelated to this contract migration; no query rewrite was attempted.

Next candidate: Trainer Relationships / Dashboard Accounts dependencies, after reviewing their actual methods and locked transaction semantics. Training Programs also remains open. Keep #919/#920/#370 open; AAR15, security, deployment and Beta acceptance are independent.

## AAR15.2c/d — Merged contract slices

The candidate work above landed in [#1236](https://github.com/sauron9521/ovranto/pull/1236) (Trainer Relationships and Dashboard) and [#1237](https://github.com/sauron9521/ovranto/pull/1237) (Training Programs). Their PR descriptions record the scoped local unit, architecture, PostgreSQL and composition evidence; both PRs are merged. The Training Programs PR reports zero tracked OpenAPI/client regeneration diff. These historical results do not constitute a fresh full-suite run at the next reviewed SHA. Preserve the two existing pure capability-policy repository allowances for locked snapshots.

## AAR15.3a — Workouts Accounts guard parity

Reviewed main [5562bc8](https://github.com/sauron9521/ovranto/commit/5562bc8e77e01c655bb8a99ad1f938f29c9d9d96), after #1240. Independent main CI was still running during review. Current Workouts service uses the existing named ACCOUNT_CAPABILITIES_READER token and its unit test imports only the reader type from Accounts. The feature guard already rejects deep paths and the named broad UsersService import for Workouts, but its stricter runtime import clause check applies only to other migrated consumers. AAR15.3a brings Workouts into that existing strict consumer map, with no new policy exceptions. The existing positive and DI fixtures remain; extend the negative fixture to reject namespace, default-plus-token, unrelated named provider, pure policy, dynamic import and wildcard re-export. This is a source-level rule, not proof of all runtime DI expressions.

No runtime, HTTP, SQL, dependency or schema changes. Local execution of the new fixture was not available; required CI remains the acceptance gate. Keep #919/#920/#370 open. Next bounded #919 candidates include Workouts-to-Exercises and Workouts-to-Trainer Relationships (each currently uses one method of the broad service); review actual ownership and transaction behavior before changing either. Full AAR15 acceptance, resolver shadow parity and shared package runtime evidence remain separate.

## AAR15.3b — Workouts-to-Exercises

Reviewed main [82079814](https://github.com/sauron9521/ovranto/commit/82079814f0dee7a1318310c3f9a9c5aab0ed018f), after merged #1241; independent main CI pending at review. Workouts uses one Exercises operation: findAvailableForWorkout. Introduce a single-operation WorkoutExerciseReader contract and WORKOUT_EXERCISE_READER token, bound via useExisting to ExercisesService. The return type derives from the existing minimal select. Preserve all arguments, error behavior, queries, caller transaction, lock order and the exact visibility predicate and select in WorkoutCreationRepository. The guard limits Workouts runtime imports to the named reader, except the two existing pure primitives in that exact locking repository. Existing service exports remain for other consumers. Boundary fixtures verify the contract and alias identity; the Nest composition probe verifies the same instance. No new package, schema or HTTP change. Local devices unavailable; CI evidence pending. Keep #919/#920 open, AAR15.3c remains separate.

## AAR15.3c — Workouts-to-Trainer Relationships

Reviewed main [452bd1a9](https://github.com/sauron9521/ovranto/commit/452bd1a93db9409ece54765b3a2933b478eb05af), after merged [#1242](https://github.com/sauron9521/ovranto/pull/1242), whose CI and real-API browser workflows passed. Independent main CI was running during review. Workouts consumes only getExerciseAccessContext. Introduce the relationship-owned ExerciseAccessReader and EXERCISE_ACCESS_READER token via useExisting: TrainerAthletesService. Preserve the existing type-only ExerciseAccessContext dependency, current persisted capability checks, actor scope, relationship queries and caller-owned transactional rechecks. No new runtime module edge, SQL, HTTP, schema or policy change. Existing services remain available to other consumers. The guard and fixtures restrict this migrated pair to the named reader and check the owning module import/export; the boundary and composition tests verify the alias identity. Local devices offline; CI pending. Keep #919/#920/#370 open. Review remaining cross-feature consumers and enforcement evidence separately; AAR15 acceptance is not implied.

## AAR15.4a — Computed require guard for migrated consumers

Reviewed main [97eb489](https://github.com/sauron9521/ovranto/commit/97eb48993c967a98e16d46a2733e237fec3f398d), after merged [#1243](https://github.com/sauron9521/ovranto/pull/1243); independent main CI was running during review. The AST parser already rejects computed dynamic imports and opted-in inner-layer computed require calls. Extend its existing computed require option to all scanned files of the five strict Accounts consumers: Workouts, Workout Analytics, Exercises, Training Programs and Trainer Relationships. Previously, a computed require outside domain/application could evade pair-specific import checks. Literal require records remain subject to the existing rules. Fixtures cover computed calls with source lines, literal forbidden public API calls, permitted built-ins and comment/string lookalikes. No new exception, dependency, runtime code or global resolver cutover. This is a bounded source-level ratchet, not proof of arbitrary dynamic loading or complete resolver parity. Keep #920 open; other Core features and Authentication contract review remain separate.

## AAR15.4b — Authentication-to-Accounts guard parity

Reviewed main [0e32d1d](https://github.com/sauron9521/ovranto/commit/0e32d1d546eb9e67e2fe9d052e56303f4551002c), after merged [#1244](https://github.com/sauron9521/ovranto/pull/1244); independent main CI was running. Read back the six Authentication runtime facade consumers (two mailers, three providers and CredentialsService) and credential mapper. Runtime consumers use the existing named UsersAuthFacade; type-only response and credential projections remain permitted. Extend the existing parser options to Authentication and require exactly the named facade value on the public Accounts entrypoint. Reject other runtime providers, mixed default or namespace imports, dynamic imports, literal and computed require, and re-exports; preserve renamed facade imports, inline types, existing module import/export checks and private-path rejection. No provider, credential, session, HTTP, database or runtime policy changes. Keep #919/#920 open; no full resolver or AAR15 acceptance implied.

## AAR15.4c — Training Programs-to-Exercises

Reviewed main [37956e3](https://github.com/sauron9521/ovranto/commit/37956e35250ff59dbf9ea36e1a9ab338c46f6f73), after merged #1245; independent main CI was running. Targeted remaining cross-feature import review found TrainingProgramExerciseService consuming findAvailableForTrainingProgram and TrainingProgramAssignmentService consuming TrainerAthletesService.findOne. This slice narrows only the former to TrainingProgramExerciseReader and TRAINING_PROGRAM_EXERCISE_READER via useExisting: ExercisesService. The consumer needs only id, name and exerciseType; the provider retains its actual result, query and independent trainer capability check. Existing caller transaction and exercise eligibility behavior are unchanged. Preserve other consumers, add pair-specific guard fixtures and type/module/composition evidence. Training Programs-to-Relationships is a separate candidate; notification transaction functions and existing pure-policy contracts remain unchanged. Keep #919/#920 open; not full AAR15 acceptance.

## AAR15.4d — Training Programs-to-Relationships

Reviewed main [62f2a8a](https://github.com/sauron9521/ovranto/commit/62f2a8ae167d298166fadd713533bca6be3720c7), after merged #1246; independent main CI was running. TrainingProgramAssignmentService uses TrainerAthletesService.findOne for assignment creation and filtered summary reads. Both paths consume only relationship identity, trainer/athlete IDs and status. Introduce ProgramRelationshipReader and PROGRAM_RELATIONSHIP_READER via useExisting: TrainerAthletesService. The contract is a type-level restriction; existing full/restricted provider projections, persisted capability checks, actor scope, errors and caller-owned write/read rechecks remain unchanged. Add pair-specific AST fixtures, module/type assertions and real composition identity checks. No SQL, HTTP, schema or new module edge. This completes the two targeted remaining broad Training Programs dependencies identified in AAR15.4c, not a complete source-graph audit. Keep #919/#920/#370 open; recheck other feature contracts and resolver parity before acceptance.

## AAR15.5a — Independent AST coverage in resolver shadow

Reviewed main [4805359](https://github.com/sauron9521/ovranto/commit/480535985b46c32b2a10c81bd25fb0c29ed44b41), after merged [#1247](https://github.com/sauron9521/ovranto/pull/1247); independent main CI was pending. The previous shadow compared original specifiers between two Dependency Cruiser graphs, which cannot detect an omission shared by both. Add an independent inventory of API TypeScript source files (including tests, excluding declarations, generated implementations and build/cache directories), using the existing AST parser. Report unique literal source/specifier pairs missing from each graph, missing source files, and computed calls separately. An unresolved graph edge counts as present for pair coverage, not as successfully resolved; existing unresolved diagnostics remain authoritative. This is diagnostic evidence only: no new required gate, rule suppression, resolver switch, runtime change or acceptance closure. Regression fixtures cover duplicate type references, common omissions, unresolved-but-present edges, isolated files and excluded generated/declaration sources. Full pinned-repository coverage and resolver cutover remain separate tasks.

## AAR15.5b — Pinned-main resolver parity evidence

Reviewed main [436e27d](https://github.com/sauron9521/ovranto/commit/436e27d4fa6ba8e125b095691557c36525566ac3), after merged [#1248](https://github.com/sauron9521/ovranto/pull/1248). Executed on sauron-MS in a clean detached worktree with Node 24.22.3, pnpm 12.18.0, dependency-cruiser 18.9.0, Vitest 5.1.2 and generated Prisma Client 7.10.1. Frozen offline install lacked node-forge 1.4.4; the frozen online install completed without a lockfile change. API workspace dependencies use source entrypoints and require no build. No database or production services were started.

| Metric                                     | Baseline | Shadow candidate |
| ------------------------------------------ | -------: | ---------------: |
| Graph modules (including dependency nodes) |      690 |              631 |
| Graph dependency records                   |     2317 |             2632 |
| Unresolved records                         |      621 |                0 |
| Core alias records                         |       64 |               64 |
| Unresolved Core alias records              |       64 |                0 |
| Raw rule errors                            |        0 |               70 |
| Missing AST source files                   |        0 |                0 |
| Missing exact AST literal pairs            |      351 |               50 |

Independent AST inventory: 588 non-generated TypeScript source files, 2586 unique literal source/specifier pairs, zero computed calls. No source-set differences between graphs. The candidate loses zero original graph pairs and adds 301 exact pairs; all 301 baseline missing non-node pairs are recovered. The remaining 50 exact AST discrepancies are Node built-in specifiers: 37 node:crypto, 4 node:path, 3 node:fs/promises, 2 node:events, and one each of node:net, node:async_hooks, node:os and node:util. A separate raw candidate graph check matched all 50 on the same source, unprefixed module name, protocol node:, coreModule true and couldNotResolve false, with Node isBuiltin validation. These are representation differences, not evidence of missing dependencies. Preserve raw exact-pair evidence; add explicit protocol-aware classification with regression fixtures in a separate AAR15.5c slice. Do not normalize arbitrary package names.

The candidate's 70 raw rule errors comprise 60 resolved Core alias misclassifications and 10 exact existing endpoint metadata test edges. Zero retained errors and zero cross-feature relative-path findings. Both named and relative workspace policy lists are empty in both graphs. The candidate resolves 15 workspace records. All 129 incoming generated Prisma entrypoint edges are resolved and marked do-not-follow; the generated client is non-followable with zero outgoing edges. The raw errors remain visible; no exception is enlarged and no cutover is approved.

Reproduce from the pinned checkout with the repository's existing dependencies and generated Prisma client:

```sh
pnpm install --frozen-lockfile
pnpm --filter @ovranto/api db:generate
node scripts/dependency-cruiser-api-shadow.mjs > /tmp/ovranto-api-shadow.json
node node_modules/dependency-cruiser/bin/dependency-cruiser.mjs --config .dependency-cruiser.api-shadow.cjs --output-type json apps/api/src > /tmp/ovranto-api-shadow-raw.json
```

The last command returns 1 for the recorded raw rule errors; its JSON remains valid for diagnostic analysis. Cross-check missing pairs against raw edges by source, module, protocol, coreModule and couldNotResolve, using Node's isBuiltin. This run is evidence for literal coverage and rule classification only, not complete runtime or TypeScript declaration resolution equivalence.

Verified on the same checkout: API architecture conventions and dependency guard passed; API architecture tests 144/144 (11 parser, 26 structure, 107 feature dependency); resolver shadow tests 4/4; required workspace named/relative import command passed. Git working tree remained clean. No full lint, typecheck, runtime unit/DB suites or full CI executed locally. Keep #919/#920/#370 and final AAR15 acceptance open. Required CI gates and resolver configuration remain unchanged.

## AAR15.5c — Node protocol representation classification

Following merged #1249, preserve the independent AST inventory's exact missingPairs and report nodeProtocolMatches and unexplainedMissingPairs separately for each graph. A match requires the same source, an unprefixed graph module, explicit node: protocol, coreModule true, couldNotResolve false and Node isBuiltin validation of the prefixed specifier. This includes prefix-only built-ins and does not normalize arbitrary packages, unresolved edges or edges from different sources. Existing raw errors, unresolved diagnostics and required guards remain unchanged. Regression fixtures exercise both successful classification and negative metadata cases. Full candidate parity evidence is evaluated independently before any resolver cutover.

## AAR15.5d — Final scoped resolver review

Reviewed clean main [1337bf0](https://github.com/sauron9521/ovranto/commit/1337bf0077dd99be2f71064b35bac2ef22ad6d47) after merged #1250. Reused the unchanged frozen dependencies and generated Prisma client in the isolated sauron-MS checkout. Actual API shadow run reproduced 588 TypeScript files, 2586 unique literal pairs, no computed calls, no missing sources, no unresolved candidate records, 50 exact missing pairs all classified as Node protocol representations, and zero unexplained missing pairs. Baseline still has 621 unresolved records and 301 unexplained pairs; candidate preserves all original graph pairs and recovers 301. Candidate raw errors remain 70: 60 alias misclassifications and ten exact metadata-test edges. Retained violations and relative cross-feature findings are zero. Generated Prisma client remains non-followable with zero outgoing edges and 129 incoming references. Both graphs report empty named/relative workspace-policy findings.

Disposition: scoped literal-inventory and resolver-shadow evidence verified; do not promote the shadow configuration to the blocking workspace gate. The raw relative-rule classifier and exact test-edge policy still need separately approved parity/cutover treatment; the API-only ESM resolver is not a universal workspace or browser resolver. Keep AST and existing workspace/client guards authoritative, retain #920 and separate owner approval for any migration of a blocking rule. No exception growth or resolver switch.

On this exact checkout, API conventions and feature dependency guards passed; API architecture fixtures 144/144; selected root architecture fixtures 34/34 (shadow 5, workspace manifest/boundaries 16, combined workspace graph 6, client profiles 7). Full workspace manifest/source boundary command passed; ten client resolver profiles reported zero errors, with existing peer ratchets unchanged (3 athlete, 1 website and 42 mobile records per applicable profile). See [ADR-006 current consumer review](../architecture/adr-006-shared-package-boundaries.md#aar156--current-consumer-and-compatibility-review) for the complementary shared package evidence. No full runtime, DB, device, release or global typecheck suite executed. Main CI was in progress at review. This is not final AAR15 owner acceptance.
