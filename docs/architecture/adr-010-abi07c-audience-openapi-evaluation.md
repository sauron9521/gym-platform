# ADR-010 — ABI07c audience OpenAPI evaluation

- **Baseline:** [main 8e93544a](https://github.com/sauron9521/gym-platform/commit/8e93544a), after [#1081](https://github.com/sauron9521/gym-platform/pull/1081).
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), [ADR-010](adr-010-segregated-api-interfaces.md), [API02 / OC08](../product-strategy/api-design-contract-management-strategy-v1.md).
- **Scope:** evaluation and recommendation only. No new endpoint, generated artifact, dependency, client migration, security approval or release GO.

## Composition evidence

ABI07b removed the eleven redundant direct business imports in [#1077](https://github.com/sauron9521/gym-platform/pull/1077), [#1078](https://github.com/sauron9521/gym-platform/pull/1078), [#1079](https://github.com/sauron9521/gym-platform/pull/1079), [#1080](https://github.com/sauron9521/gym-platform/pull/1080) and [#1081](https://github.com/sauron9521/gym-platform/pull/1081). The five audience roots import 22 route-owning leaves. Root infrastructure, global authentication, middleware, guards and operational interfaces are retained. The final production-only composition suite passed 72 tests; the #1081 local targeted run passed 325 tests in 35 suites with PostgreSQL and Redis, and both CI workflows passed. [ABI07a](adr-010-abi07a-composition-inventory.md) remains historical inventory; ABI08 will reconcile the full acceptance record.

## Current contract pipeline

One NestJS process, one canonical OpenAPI 3.0 artifact and one generated client remain the authorities:

`createOpenApiDocument(AppModule)` → `apps/api/openapi/openapi.json` → `openapi-typescript` → `packages/api-client/src/generated/schema.d.ts` → `openapi-fetch` / `@gym/api-client`.

The current exporter uses Swagger with the existing Zod-to-OpenAPI converter and stable operation IDs. CI runs `pnpm api:contract:check` in its isolated PostgreSQL job and compares both generated files to Git. Web, Mobile, Trainer and Admin already consume the shared package; not every request is necessarily routed through it. The canonical snapshot at the baseline contains 95 paths, 117 operations, 117 unique operation IDs, three security schemes and zero named component schemas; the response schemas are largely inline. Canonical Git blob IDs: OpenAPI `9d216f9cd9fb06fcdcf35e9aca0e119fe40bccd3`, client declaration `e07cb948185e28bd30a9d9e49106c63cf5e5fec0`.

Runtime Swagger UI and JSON are gated by `ENABLE_OPENAPI` in bootstrap; metrics are excluded from this canonical product contract, while two health probes are present. Keep this policy unchanged. No filtered document is automatically approved for public distribution.

## Actual scoped Swagger experiment

Booted the production AppModule in an isolated worktree with PostgreSQL 17, applied all 24 migrations and seeded the exercise library. Temporarily parameterized the existing document factory with Swagger document options in the worktree and ran one Vitest E2E evaluation without modifying the production module graph or overriding guards. The full generated document deep-equaled the committed canonical JSON. For each audience, scanned the actual direct leaf imports using Swagger `include` and `deepScanRoutes: false`; also measured root-only and deep-scan alternatives. HealthModule was scanned separately.

| Ownership            |                     Leaves | Paths | Operations | Root-only scan | Root + deep scan |
| -------------------- | -------------------------: | ----: | ---------: | -------------: | ---------------: |
| Public               |                          3 |    14 |         14 |              0 |               14 |
| Shared               |                          8 |    29 |         37 |              0 |               37 |
| Athlete              |                          5 |    18 |         24 |              0 |               24 |
| Trainer              |                          2 |    19 |         25 |              0 |               25 |
| Admin                |                          4 |    15 |         15 |              0 |               15 |
| Health (operational) |                          1 |     2 |          2 |              2 |                2 |
| Canonical            | 22 product leaves + Health |    95 |        117 |              — |                — |

All 117 method/path pairs appeared in exactly one ownership partition; each complete operation object deep-equaled its canonical counterpart. The union of the partitions exactly matched the canonical operation-key set. Deep scan currently returned the same operation-key sets as explicit leaves, but root-only scanning returned no product routes. Explicit leaves give more deliberate scope than relying on recursive scanner behavior as the graph evolves.

Two path items cross ownership: `GET /exercises` and `GET /exercises/{id}` belong to Public, while `POST /exercises` and `PATCH /exercises/{id}` / `DELETE /exercises/{id}` belong to Shared. Filter by HTTP method **and** path, never by path alone. URL prefixes and Swagger tags are not reliable ownership keys: Admin owns four `/auth/admin-*` operations, and Authentication/Sessions/Exercises/Training Programs tags span boundaries. Use leaf ownership to discover operation keys, then project those keys from the canonical document rather than maintaining separate schemas.

### Security and metadata limitations

Every unpruned scanned view still advertised all three canonical security schemes, including `adminSessionCookie` in Public. Public's 14 operations had no nonempty operation security array; Shared had four such operations, and Admin had two. These observations describe documentation metadata, not authorization: for example logout, credential intake and session endpoints have their own runtime policy. Do not infer anonymous access from missing metadata or treat ownership as a permission list. API02/OC04 and QA contract-completeness work must review actual decorators, guards, cookie/CSRF policy and negative HTTP tests before changing or publishing metadata.

The experiment had no named schema components. Future filtered views must preserve all reachable references, including nested schemas, callbacks, links, discriminators and security requirements, preserve relevant path-level metadata, and explicitly exclude unrelated component definitions and operational or Admin-only details from any externally approved view. Use a proven OpenAPI-aware resolver if needed; do not hand-roll a general reference pruner or make an unreviewed dependency addition. Keep private documentation access controls separate from schema filtering.

## Typed-client feasibility experiment

The installed `openapi-typescript 7.13.0` generated declarations successfully for all six individual views and three illustrative consumer unions using temporary files only. Combined views merge method entries within shared paths. These are feasibility samples, not approved application allowlists:

| Illustrative profile | Included ownership partitions       | Paths | Operations |
| -------------------- | ----------------------------------- | ----: | ---------: |
| Athlete              | Public + Shared + Athlete           |    59 |         75 |
| Trainer              | Public + Shared + Trainer + Athlete |    78 |        100 |
| Admin                | Admin only                          |    15 |         15 |

Trainer includes Athlete in the broad experiment because an approved trainer can still act as an athlete; this does not establish that the Trainer app consumes every Athlete operation. Admin-only is a minimal experimental projection, not proof that Admin can be migrated without additional public/shared bootstrap or operational contracts. Inspect real call sites (including direct fetch, SSR, native and session flows), cross-role use cases and actual authentication policy before approving client profiles. No consumer build or typecheck against a restricted profile was performed.

Declaration generation success proves generator compatibility with these sample documents, not runtime compatibility, a security boundary, smaller JavaScript bundles or faster builds. Type-only declarations are erased at runtime; duplicating declarations may increase generation/CI maintenance. Keep the existing `@gym/api-client` and its cookie/bearer/SSR integration boundaries. A future compile-time constrained profile can reuse the same transport and canonical operation types; do not publish five independent clients or duplicate authentication logic.

## Recommendation and follow-up

- Retain one canonical contract, one generated declaration and one shared transport. Complete ABI08 before a separately scoped OC08 implementation; no public or runtime audience endpoints in this PR.
- First deliver internal/offline derived documentation from explicit audience ownership and canonical operation selection. Keep operational health distinct; never expose internal metrics by changing the canonical contract.
- Require deterministic generation, unique operation IDs, exhaustive/disjoint ownership at method/path level, exact canonical operation equality, reference closure, metadata review and fail-closed handling of unknown/unclassified operations. For combined profiles preserve cross-audience method entries. Test all actual consumers and negative authorization cases before narrowing a client.
- Existing contract drift, approved LF02 oasdiff adoption and completeness review remain independent; do not introduce another source of truth, CI gate or library in this evaluation. Reuse #909 and OC08 rather than opening duplicate work. Core organization remains deferred to ABI08 and explicit owner review ([#964](https://github.com/sauron9521/gym-platform/pull/964)).

## Reproduction outline

At the pinned baseline, install frozen dependencies, generate Prisma, configure an isolated local test DB ending in `_test`, migrate and seed. Use the existing E2E runner and an AppModule-only fixture. In a temporary experiment only, pass Swagger options through the existing `createOpenApiDocument` factory while keeping its configuration, converter and operation-ID factory unchanged:

```ts
// In a disposable fixture, roots are the five real audience module classes.
const leaves = Reflect.getMetadata(MODULE_METADATA.IMPORTS, root);
const view = createOpenApiDocument(app, {
  include: leaves,
  deepScanRoutes: false,
});
```

Compare each standard HTTP method/path key and full operation object against the unfiltered document; assert no duplicate ownership and exact union coverage. Compare the unfiltered document against the committed JSON. Include HealthModule separately and check excluded metrics. For a candidate client profile merge the selected paths by method, not by replacing whole path items, then run `openapi-typescript <temporary-view.json> -o <temporary-view.d.ts>` using the pinned package. Keep the temporary test and documents outside committed artifacts; restore the document factory and run the existing canonical drift check. This evaluation is not a permanent generator or a new test gate.
