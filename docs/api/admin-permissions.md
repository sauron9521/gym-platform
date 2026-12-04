# Administrative permissions — foundation

The API now contains a deny-by-default, server-side permission registry,
`@RequireAdminPermissions()` metadata decorator and a global
`PermissionsGuard`. Existing routes without the decorator remain unchanged.
This is infrastructure for future dedicated Admin controllers, not a complete
administration authorization product.

The existing Prisma role enum remains `ATHLETE | TRAINER | ADMIN`.
Only `ADMIN` receives `admin.console.read` from this registry; no
account-management, moderation, role assignment or audit-read permissions
are granted by default. Never authorize privileged API writes from a
client-side feature flag or from the admin UI alone.

Follow-up PRs must add an explicit SUPERADMIN persistence/assignment model,
per-account scoped permissions, admin sign-in and session strategy, audit-log
storage and API integration/e2e tests before any admin mutation endpoints
are enabled. A user merely possessing the existing `ADMIN` role must
not automatically become a super-admin.

## Permission metadata behavior

Controller and method permissions are cumulative; a method cannot weaken the
controller's requirements. Empty or malformed explicit annotations fail closed.
Routes without permission annotations keep their existing authorization behavior.

Before enabling any Admin route, add integration/e2e tests proving that the
authenticated user is available when the global PermissionsGuard runs. NestJS
global guards execute before controller and method guards. Merely adding
`@Authenticate()` to a controller is not proof of correct guard ordering.

## Admin capability transition (R4 / #288)

The [transition proposal](admin-capability-transition.md) describes the
accepted independent capability direction and the still-exclusive legacy
ADMIN implementation, with a staged migration and approval gate. The
current configured operator allowlist is transitional, not a persisted
SUPERADMIN membership. Do not enable role assignment, change effective
permissions or remove session isolation from this documentation update.

## Persisted staff permission policy (R4d.2a)

The new pure persisted policy explicitly maps SUPER_ADMIN to the eight
existing registered permissions, ADMIN to console read only, and MODERATOR
to none until a scoped review. Unknown, empty and malformed requirements
deny; all requested permissions must pass. The Accounts membership reader
checks current persisted state, with a locked variant for protected
transactions. Shadow comparison uses this same map. The currently deployed
legacy guard and allowlist behavior are unchanged. These primitives do not
establish Admin session purpose, MFA assurance or a release cutover.
