# NM08.2 — OpenAPI response completeness

Reviewed main [`86d26cfb`](https://github.com/sauron9521/gym-platform/commit/86d26cfb60452bb122d42467f320872db69412df) after [NM08.1](nm08-contract-database-naming-audit.md). Resolve R2 for all fifteen audited responses using existing Nest Swagger and response-contract helpers; preserve R1 operation identifiers.

## Contract changes

- Health live and ready: status JSON, unchanged HTTP 200 and version-neutral routes.
- PATCH /users/me: reuse the existing GET /users/me and PATCH /users/me/preferences schema, without changing either existing response schema or tightening profile requiredness. Preserve date-only birthday, JSON number weight and nullable profile; no private credential or avatar key.
- Avatar upload/delete: avatarUrl projection; public read declares binary image/png, image/jpeg and image/webp content, matching the storage MIME policy. Existing response headers and access behavior remain unchanged.
- Sessions: opaque string id, timestamps, nullable userAgent, current flag; no raw session token or private metadata.
- Email verify and password reset: email/emailVerified and existing mfaRequired schema respectively. Accepted resend/forgot responses explicitly describe no response body, unchanged 202.
- Body measurements: exact existing public projection, nullable numeric metrics (not Prisma decimal strings), notes, timestamps and paginated data/meta; omit userId. Existing statistics metadata and DELETE 204 unchanged.

The canonical OpenAPI and generated API client were regenerated, never hand-edited. Semantic comparison against the reviewed main proves exactly fifteen changed success response objects, with all other document content, 95 paths, 117 operationIds, methods, request parameters, request bodies, security metadata, and response status sets unchanged. Thirteen previously undocumented body-bearing responses now have schemas; two intentional void responses have descriptions. No controller or method rename, no change to StableHttpOperation, rate-limit keys, schema/migrations, runtime logic or dependencies.

The existing StableHttpOperation decorator preserves both operation ID and default throttle bucket for selected split controllers. Retain it, including its specific budgets. For future controller/handler renames, review affected ID and throttle bucket preservation before changing source identifiers. Do not globally apply the decorator or modify throttle configuration in a metadata PR. LF02 oasdiff remains a separate compatibility task.

## Acceptance checks

Two response-schema unit tests check public measurement select parity, numeric nullability, pagination and session/avatar/auth/health shape. Two provider E2E tests validate completeness (exact intentional bodyless exceptions, image content types, profile schema reuse) and actual health, profile, session and measurement create/list/detail/update JSON against the generated document. Existing auth, user/avatar, measurement and health regression suites remain in force. The first local E2E attempt exposed a fixture cleanup FK violation (profile restricts user deletion); explicit fixture-scoped profile cleanup corrected it without changing application code or constraints.

Local verification uses a disposable PostgreSQL 17 container with a unique test DB and published loopback port; deploy existing migrations and compare actual database to current schema. The test container is removed after each run. Do not use the working development database or production credentials. Browser/device release acceptance and full E2E suite remain independent.

Next: NM08.3 bounded Profile.heightCm / weightKg logical field rename, keeping physical columns and HTTP contract unchanged. R5 remains separate feasibility review; R3/R6/R11 retain separate owner GO. No API version cutover, issue closure or release approval.
