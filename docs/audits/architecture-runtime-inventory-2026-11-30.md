# Architecture runtime inventory — 2026-11-30 (SA01c)

Reviewed main: [b1324138](https://github.com/sauron9521/gym-platform/commit/b1324138c12faa45e6ca71b8c156e8e7baa34c40). Owner: [#918](https://github.com/sauron9521/gym-platform/issues/918). Complements [SA01a](architecture-composition-baseline-2026-11-30.md), [SA01b](architecture-source-graph-baseline-2026-11-30.md) and [AG01–AG10](../product-strategy/architecture-governance-strategy-v1.md). This is a local, source-level inventory, not a production configuration review, live load test or multi-instance acceptance.

## Process-local state

| Source component                      | Observed state                                                                    | Disposition                                                                                                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DistributedThrottlerStorage           | Memory throttler when Redis is absent; connection promise and availability status | Memory counters are correctness-relevant and single-process only. Require shared Redis for multi-instance scope; fail closed on configured Redis failure. Connection state is local. |
| HttpMetricsRegistry                   | Fixed-cardinality counters, buckets and in-flight gauge                           | Non-authoritative telemetry; scrape each process, account for resets.                                                                                                                |
| NotificationWorkerMetricsRegistry     | Fixed-cardinality result counters and latency buckets                             | Non-authoritative per-process telemetry; aggregate by worker and replica.                                                                                                            |
| NotificationQueueMetricsService       | Cached bounded DB snapshot and shared in-flight promise                           | Local observational cache; do not sum identical shared queue gauges across replicas.                                                                                                 |
| HealthController                      | Draining flag and shared readiness probe                                          | Local lifecycle state; test traffic removal and bounded shutdown per instance.                                                                                                       |
| Three notification scheduler services | Draining flags                                                                    | Local admission control; PostgreSQL coordinates claims/retention.                                                                                                                    |
| request-database-timing.ts            | AsyncLocalStorage request timing                                                  | Request-scoped diagnostic context, not durable state.                                                                                                                                |
| Mail/config and RBAC sets             | Configuration-derived or constant sets                                            | Ensure configuration parity across replicas; do not treat these as distributed mutable stores.                                                                                       |

Source locations: apps/api/src/common/rate-limit, common/http-metrics, common/request-context, common/config, common/rbac, infra/health and core/notifications/services. Map/Set usages inside individual repository/service operations were distinguished from long-lived provider state. The grep and selected source review are not a proof that all framework-internal state, dependency caches or deployment-specific state has been discovered.

## Scheduled work and coordination

Five non-test Cron decorators were observed under apps/api/src. All five use waitForCompletion, which prevents overlapping invocations within one process, not across replicas.

| Job                              | Schedule         | Cross-process mechanism observed                                                              | Owner              |
| -------------------------------- | ---------------- | --------------------------------------------------------------------------------------------- | ------------------ |
| TokenCleanupService              | Daily 03:00 Kyiv | Dedicated pg.Client session advisory lock; bounded committed deletion batches                 | #923               |
| AvatarOrphanCleanupService       | Daily 04:00 Kyiv | None explicit in the service; aged-file grace period, bounded sample and DB reference recheck | #921 / #923        |
| OutboxDispatchService            | Every 15 seconds | PostgreSQL SKIP LOCKED claim, attempt and lease fencing, retry                                | #568 / #569 / #923 |
| NotificationEmailDispatchService | Every 15 seconds | SKIP LOCKED claim, claim token, lease, fenced completion, ambiguous send handling             | #569 / #923        |
| NotificationRetentionService     | Every 15 minutes | Apply mode transaction advisory lock and row locks; preview is read-only                      | #579 / #923        |

Evidence: core/auth/services/token-cleanup.service.ts and auth-cleanup-lock.service.ts; core/users/avatar/avatar-orphan-cleanup.service.ts; core/notifications/services and repositories. Auth cleanup uses its own dedicated connection, not a pooled interactive transaction across the entire batch. Avatar cleanup scans aged keys, rechecks DB references and removes orphan files; shared-storage coordination remains to be evaluated with its storage contract. Do not infer that duplicate invocations necessarily cause duplicate harmful effects.

Outbox and delivery use database time for claim/lease decisions. Email sending can be ambiguous if the external transport accepts a message but completion fails; do not promise exactly-once external delivery. Retention apply serializes through a transaction-scoped lock; preview may execute concurrently without writes. Notification dispatch and email default disabled; retention defaults off. Email requires dispatch and SMTP configuration. Defaults are not proof of live environment settings.

## External dependencies and resource budget

- PostgreSQL: PrismaService uses RequestTimedPrismaPg, UTC initialization, validated pool maximum 1–50 (default 10), connect timeout 5000 ms and idle timeout 10000 ms. Connect on module init, disconnect on application shutdown. Auth session/token/MFA stores are Prisma-backed; auth account throttle delegates to the common throttling storage. Cross-instance sessions, revocation and concurrent writes still require evidence.
- Pool planning example: two API processes at the default maximum reserve a nominal 20 pooled connections, plus up to two dedicated auth cleanup contenders while they acquire/check the lock. Add migrations, operators, any future worker, other clients and DB headroom. This is an illustrative upper budget for these components, not measured saturation or an approved production connection limit. #922 owns the full budget.
- Redis: DistributedThrottlerStorage creates an ioredis client only if REDIS_URL is configured, uses atomic Lua increments and disables offline queuing and automatic resend of unfulfilled commands. Connect and command timeouts are 2000 ms. A configured Redis failure returns service unavailable rather than falling back to memory. Without Redis, the service uses process-local counters. Multi-instance configuration must exclude that mode and use consistent secrets/policies/key namespace. No Redis queue adoption implied.
- Filesystem: AvatarDiskStorage defaults to uploads/avatars under the process working directory, or AVATAR_STORAGE_DIR. Exclusive file creation, validated keys and bounded orphan sampling are observed. Independent replica filesystems do not provide shared access. #921 owns the storage port/adapter and migration; #923 owns replica evidence. The OpenAPI exporter writes a generated file as build tooling, not user media.
- SMTP: authentication mail and optional notification delivery require their configured transport. Production schema requires encrypted SMTPS; email dispatch also checks its flags. No live connection, credential or provider test was performed.
- Lifecycle: main.ts enables shutdown hooks. Health readiness checks PostgreSQL and configured throttling storage with a shared five-second deadline and rejects while draining; liveness is dependency-free. The notification services stop admitting work on module destruction and Prisma/Redis release resources on application shutdown. Existing implementation does not prove the load balancer drain sequence, in-flight operation completion or recovery under forced termination.

## Architecture policy gaps and exception candidates

These are baseline classifications, not newly granted waivers or additional mandatory gates. The existing feature guard accepts foreign service/type paths, module entrypoints and public-api; value imports from service paths must have the owning Nest module imported and the provider exported. SA01b's eleven deep-import candidates are permitted by that general rule, not eleven formal owner-approved exceptions.

| Candidate                  | Existing evidence                                                                                                                             | Follow-up                                                                     |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Public contract transition | Ten Auth-to-Users and one Workouts-to-Users non-entrypoint records from SA01b                                                                 | #919, N10; narrow selected contracts and retain DI/authorization parity       |
| Inner-layer opt-in         | Explicit trainer-athletes, training-programs and workouts set in check-feature-dependencies.mjs; other observed inner layers not yet included | #920; inventory and fixture-based expansion, no automatic blanket enforcement |
| Type-only and mixed cycles | SA01b reported Mobile auth source cycle with type-only return edge and mixed feature projection in Core                                       | #1006 / #919; distinguish runtime from type-only before action                |
| Alias resolution           | Existing dependency-cruiser include-only output omits some extensionless Core alias edges; separate AST/workspace guards remain authoritative | #918 / #920 and NM05; resolve and compare parity before changing rules        |
| Source graph exclusions    | Generated, build and cache directories; src-only graph scope; separate source/test checks                                                     | #918; record scope and retain existing enforcement                            |

The inspected feature guard does not contain a per-import exception registry for those permitted service/type paths. The opt-in set and graph scope are policy boundaries, not an excuse to weaken existing guards. A complete cross-tool exception registry, including any independently maintained tooling allowances, remains a separate reconciliation task. Security audit exceptions have their own [policy](../security/security-audit-exceptions.md); do not convert them into architecture exceptions.

## Reproduction

From the reviewed checkout after frozen install, inspect tracked non-test source with the existing tools. These searches identify candidates rather than prove semantics.

```bash
git rev-parse HEAD
git grep -nE '@(Cron|Interval|Timeout)\(' -- apps/api/src ':!**/*.spec.ts' ':!**/test/**'
git grep -nE 'on(ModuleDestroy|ApplicationShutdown|ModuleInit)|enableShutdownHooks\(' -- apps/api/src ':!**/*.spec.ts' ':!**/test/**'
git grep -nE 'new (Map|Set|WeakMap|WeakSet)|private .*Promise' -- apps/api/src ':!**/*.spec.ts' ':!**/test/**'
pnpm --filter @gym/api architecture:check
pnpm --filter @gym/api architecture:deps
pnpm --filter @gym/api test:architecture
```

Review the scheduler services, corresponding repositories, configuration schema and lifecycle components named above. Use disposable shared test PostgreSQL/Redis and isolated filesystem fixtures only in a later authorized runtime slice; do not inspect live credentials or operate production services.

## Remaining acceptance

SA01c records a bounded runtime-resource and policy-gap inventory. SA01 remains open for cumulative evidence reconciliation and the remaining cross-tool exception/resolution coverage. Existing #921, #922, #923, #568/#569 and #579 own implementation or runtime evidence; #351/#352 retain release gates. No new issue, runtime code, dependency, environment, infrastructure or guard changes. No release or horizontal-readiness claim.
