# ADR-010 — ABI07a composition inventory

- **Baseline:** [main 3bfaeed0](https://github.com/sauron9521/gym-platform/commit/3bfaeed04893ff12c75f0da325a57bfa06cec98d), after [ABI06f acceptance](adr-010-abi06f-migration-review.md).
- **Tracking:** [#909](https://github.com/sauron9521/gym-platform/issues/909), [ADR-010](adr-010-segregated-api-interfaces.md).
- **Scope:** static composition inventory and proposed acceptance gates; no runtime change or release authorization.

## Root and audience graph

`apps/api/src/app.module.ts` imports all five audience modules and all eleven controller-free business modules directly. Each business module also has a direct audience-leaf importer. The table lists candidate redundant root edges, not proven-safe removals. Nest's module identity and global-provider visibility must be tested; multiple import edges alone do not prove multiple instances.

| Business module         | Audience leaf importers (including auxiliary imports)                       | Business imports                  |
| ----------------------- | --------------------------------------------------------------------------- | --------------------------------- |
| Auth                    | Public/Auth, Shared/Auth, Admin/Auth                                        | Users; RateLimitStorage           |
| Users                   | Public/Users, Shared/Users, Admin/Users, Shared/Notifications               | None                              |
| TrainerOnboarding       | Shared/TrainerOnboarding, Admin/TrainerOnboarding                           | AdminAudit                        |
| Notifications           | Shared/Notifications, Admin/Notifications                                   | NotificationWorkerMetrics         |
| AccountDeletionRequests | Shared/AccountDeletionRequests                                              | RateLimitStorage                  |
| BodyMeasurements        | Athlete/BodyMeasurements                                                    | None                              |
| WorkoutAnalytics        | Athlete/WorkoutAnalytics                                                    | Users                             |
| TrainerAthletes         | Shared/TrainerAthletes, Trainer/TrainerAthletes, Public/Exercises           | Users                             |
| Exercises               | Public/Exercises, Shared/Exercises, Athlete/Exercises                       | TrainerAthletes, Users            |
| TrainingPrograms        | Shared/TrainingPrograms, Athlete/TrainingPrograms, Trainer/TrainingPrograms | Exercises, TrainerAthletes, Users |
| Workouts                | Athlete/Workouts                                                            | Exercises, TrainerAthletes, Users |

Five audience roots have 22 leaf modules (Public 3, Shared 8, Athlete 5, Trainer 2, Admin 4) and 34 product controller files (7, 10, 5, 7, 5 respectively). All eleven business module declarations contain `controllers: []`. The last ABI06f review records 95 canonical OpenAPI paths and 117 unique operations. Health and metrics are operational interfaces, not additional audience routes.

## Root-owned composition and lifecycle

| Root import or registration       | Ownership and acceptance constraint                                                                                                                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ConfigModule.forRoot              | Global validated configuration; retain registration and validation.                                                                                                                                                              |
| AuthenticationModule.forRootAsync | Preserve dynamic configuration, token/session purpose, handler/store resolution and mail URL policy; AuthModule is a separate business module.                                                                                   |
| MailModule.forRootAsync           | Preserve existing mail transport/config and template path.                                                                                                                                                                       |
| PrismaModule                      | Global PrismaService, connection initialization and shutdown; keep one instance and explicit root registration.                                                                                                                  |
| ThrottlerModule.forRootAsync      | Uses RateLimitStorageModule; preserve distributed storage identity, policies, guard order and shutdown.                                                                                                                          |
| ScheduleModule.forRoot            | Retain one scheduler registration; preserve existing jobs and lifecycle.                                                                                                                                                         |
| AdminAuditModule                  | Also imported by Admin/Users and TrainerOnboarding; leave explicit infrastructure composition outside ABI07b business-edge removal.                                                                                              |
| NotificationWorkerMetricsModule   | Also imported by Notifications; root NotificationQueueMetricsService needs the exported registry. Keep the root import.                                                                                                          |
| HealthModule                      | Imports PrismaModule and RateLimitStorageModule; retain operational routes and dependency probes.                                                                                                                                |
| AppModule providers/controllers   | HttpMetricsController, HttpMetricsRegistry, NotificationQueueMetricsService, APP_FILTER/ApiExceptionFilter and APP_GUARD aliases for ThrottlerGuard, RolesGuard and PermissionsGuard. Preserve provider identity and ordering.   |
| AppModule.configure               | RequestContextMiddleware, AuthNoStoreMiddleware, PrivateApiNoStoreMiddleware in the existing order and wildcard scope. AuthNoStoreMiddleware is imported from the Auth public API; its source import alone is not a module edge. |

`main.ts` enables shutdown hooks. PrismaService has initialization and shutdown hooks; DistributedThrottlerStorage closes on application shutdown; HealthController and three notification job services have module-destroy hooks. Preserve these lifecycles. Do not move operational routes into the public product API.

## Scheduled provider inventory

| Owner         | Provider                         | Schedule                | Constraints                                                                                         |
| ------------- | -------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------- |
| Auth          | TokenCleanupService              | Daily 03:00 Europe/Kyiv | AuthCleanupLockService, session/token stores, advisory lock and bounded batches.                    |
| Users         | AvatarOrphanCleanupService       | Daily 04:00 Europe/Kyiv | Local storage, repository recheck, grace period; no distributed cleanup lock shown in this service. |
| Notifications | OutboxDispatchService            | Every 15 seconds        | Existing dispatch/claim and destroy behavior.                                                       |
| Notifications | NotificationEmailDispatchService | Every 15 seconds        | Existing delivery/claim and destroy behavior.                                                       |
| Notifications | NotificationRetentionService     | Every 15 minutes        | Existing retention and destroy behavior.                                                            |

All five use `waitForCompletion: true`; preserve that option and exactly one registration per application context. This is not proof of multi-replica exclusivity. Distributed job/storage readiness belongs to [SA04 #921](https://github.com/sauron9521/gym-platform/issues/921) and [SA06 #923](https://github.com/sauron9521/gym-platform/issues/923), coordinated with the [Background Workers strategy](../product-strategy/background-workers-strategy-v1.md). No worker extraction, new queue or Core decision is authorized.

## ABI07b proposed delivery and acceptance

1. Re-pin main and compare static imports. First remove only redundant direct business-module edges with proven runtime parity; keep infrastructure registrations unchanged. Start with a small low-coupling group if evidence favors multiple PRs. Do not alter exports, add global modules, change middleware order or weaken architecture checks to make the graph compile.
2. Extend the existing `apps/api/test/e2e/infra/app.e2e-spec.ts` composition suite before or with removal. It already checks scoped real providers, relocated controllers, notification providers, distributed storage and Prisma singleton identity. Verify all eleven business modules remain reachable exactly once, all audience leaves and controllers retain ownership, and representative injected dependencies resolve to the same instance. Check actual scheduler registry count/ownership, not only decorator presence; ensure five jobs, no duplicate starts and clean shutdown. Use disposable PostgreSQL and appropriate isolated Redis configuration.
3. Treat Auth/Users as sensitive edges: verify authentication handler/store identity, session/MFA, rate-limit behavior and middleware on success and error responses; retain root registration if parity is not demonstrated. Compare health and internal metrics access, global guards/filter and middleware behavior. Use existing HTTP/E2E and real database tests, including auth, account deletion, notifications, workout set rate-limit, health and metrics.
4. Compare full canonical OpenAPI and generated client against the pinned baseline (including paths, methods, security and operation IDs), and verify route registration exactly once. Run existing architecture:check, architecture:deps, test:architecture, affected quality checks, required CI and Web Integration E2E. Record exact head, actual pass/fail and skipped checks; no acceptance on static reachability alone.
5. ABI07c evaluates audience OpenAPI views independently, without changing canonical contracts. ABI08 reconciles evidence and acceptance; [#964](https://github.com/sauron9521/gym-platform/pull/964) defers the Core organization decision until then. The broader dependency and scalability inventory remains [SA01 #918](https://github.com/sauron9521/gym-platform/issues/918); do not duplicate it here.

## Reproduce the static inventory

At the pinned commit, inspect tracked files rather than an uncommitted checkout:

```sh
git show 3bfaeed0:apps/api/src/app.module.ts
git ls-tree -r --name-only 3bfaeed0 apps/api/src/api apps/api/src/modules
git grep -n 'controllers: \[\]' 3bfaeed0 -- 'apps/api/src/modules/*.module.ts'
git grep -n -E '@(Cron|Interval|Timeout)\(' 3bfaeed0 -- apps/api/src
git grep -n -E 'onModuleInit\(|onModuleDestroy\(|onApplicationShutdown\(' 3bfaeed0 -- apps/api/src
```

Inspect each audience and business `*.module.ts` declaration and exclude test files when counting lifecycle hooks. Static evidence is from the pinned tree; no fresh runtime boot, scheduler execution, contract regeneration or E2E is claimed in this inventory.
