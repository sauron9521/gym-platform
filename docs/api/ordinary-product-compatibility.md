# R4e.1 — Ordinary product compatibility inventory

- Status: reviewed source inventory and proposed sequence, not implementation acceptance.
- Baseline: [main 7e25bca5](https://github.com/sauron9521/ovranto/commit/7e25bca5557058bdcbb0ae9f5fccce203048d818) (#1302), 2026-12-04.
- Scope: #288 / #380; preserve the completed bounded #361 compatibility scope.
- R4d.2c.2 actual membership-v2 MFA issuance/rotation remains incomplete. This independent inventory does not unblock or authorize it.
- No permission, database, API contract, feature flag, deployment or client change.

## 1. Current and proposed compatibility

The three booleans returned by `GET /users/me/capabilities` are currently
account-derived, not session grants. The existing admin boolean reflects
the legacy mutually exclusive User.role=ADMIN, not AdminMembership and
not verified Admin-cookie authorization. In the reviewed code, a non-ADMIN
identity's persisted staff membership does not change its ordinary grants.
A legacy ADMIN account is still excluded from ordinary Athlete/Trainer
eligibility, even if it has a current active TrainerProfile.

| Active, non-deleted identity                                                     | Current ordinary athlete/trainer/admin | Proposed ordinary target, subject to mapping approval                                                                                                            |
| -------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ATHLETE, no approved TrainerProfile                                              | true/false/false                       | Athlete only                                                                                                                                                     |
| ATHLETE, active TrainerProfile                                                   | true/true/false                        | Athlete and Trainer                                                                                                                                              |
| TRAINER, no TrainerProfile                                                       | true/true/false                        | Preserve legacy compatibility until explicit retirement of this fallback                                                                                         |
| TRAINER, inactive TrainerProfile                                                 | true/false/false                       | Athlete only                                                                                                                                                     |
| Any eligible non-ADMIN above with an active, pending or revoked staff membership | Same as corresponding ordinary role    | Ordinary capabilities independent of membership lifecycle                                                                                                        |
| Legacy ADMIN, with or without TrainerProfile                                     | false/false/true                       | No change before reviewed identity mapping and coordinated cutover; target Athlete eligibility independent of staff role, Trainer only with independent approval |
| Suspended/deleted account or invalid ordinary session                            | No authorized private product access   | Deny, regardless of membership                                                                                                                                   |

A valid Admin-purpose cookie is never a product credential. An ordinary
cookie/bearer is never proof of Admin authority. Membership revocation
must affect Admin authorization without deleting historical ordinary
workouts or unrelated ordinary grants. Account suspension/deletion is a
separate identity-level transition.

## 2. Server resource inventory

Paths below are relative to `apps/api/src`. This is a targeted review of
direct role checks and known capability boundaries, not exhaustive static
proof of every transitive query, caller, race or client bundle.

| Area                                | Reviewed source / current coupling                                                                                                                                                                                                                                  | Required change at the coordinated migration                                                                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts                            | `core/accounts/policies/account-capabilities.policy.ts`, `core/accounts/services/users.service.ts`, UsersRepository capability snapshots and write locks                                                                                                            | Keep read and locked write policy equivalent; decouple ordinary eligibility from staff status only after mapping and session-realm gate; preserve trainer revocation and profile-less legacy compatibility                                                 |
| Workout                             | `core/workouts/policies/workout-access.policy.ts` active owner role not ADMIN; existing locked capability checkpoints                                                                                                                                               | Migrate query predicates and writes together; maintain owner-only, lifecycle and replay rules                                                                                                                                                              |
| Exercise                            | `core/exercises/policies/exercise-access.policy.ts`, `repositories/exercise-trainer-access.repository.ts`, `services/exercises.service.ts` actor role branches, source, active-owner and sharing checks                                                             | Distinguish ordinary personal/Trainer operations from global catalog moderation by trusted realm; retain own custom, explicit grant, active relationship and TrainerProfile restrictions; never turn shared ordinary catalog routes into a staff authority |
| Program                             | `core/training-programs/policies/training-program-owner-read.policy.ts`, `repositories/training-program-assignment.repository.ts` owner/participant filters and raw role predicate                                                                                  | Preserve parent/child ownership, active assignment, draft/publication and transaction checks; migrate eligibility consistently                                                                                                                             |
| Relationships                       | `core/trainer-athlete-relationships/policies/trainer-athlete-read.policy.ts`, `repositories/lock-active-relationship-actor.ts` and participant locks                                                                                                                | Preserve initiator, participant identity, active relationship, current approval, contention denials and cleanup semantics                                                                                                                                  |
| Ordinary notifications              | `core/notifications/domain/{program,review,trainer}-notification.policy.ts`, `repositories/notification-delivery.repository.ts`, `interfaces/shared/notifications/controllers/notification-inbox.controller.ts` active non-ADMIN filters and Trainer audience check | Keep event recipient, audience and owner constraints; no Admin inbox or administrative event delivery through ordinary transport                                                                                                                           |
| Admin review/notification/directory | `core/trainer-onboarding/repositories/trainer-review.repository.ts`, `core/notifications/domain/admin-notification.policy.ts`, `repositories/{admin-notification-inbox,dispatch-admin-review-notification}.ts`, UsersRepository privileged reads                    | R4d dependency, not ordinary authorization: explicit permission and verified Admin realm throughout the transaction/recipient selection                                                                                                                    |

The direct legacy role predicates must not simply be removed as isolated
edits: the exercise catalog still contains ADMIN-specific global management
logic, and the current legacy role also drives client routing. Review
analytics, body measurements, outbox fanout, cached DTOs and raw SQL beyond
this initial inventory before claiming R4e completion. Keep existing R1–R3
owner and transaction-lock regression suites.

## 3. Client and API contract inventory

| Consumer     | Reviewed source                                                                                                                                | Current behavior / compatibility requirement                                                                                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordinary API | `apps/api/src/interfaces/shared/accounts/controllers/users.controller.ts`                                                                      | Exact three-boolean capability schema (additionalProperties=false); /users/me retains legacy role enum; no privilege proof in response                                                                           |
| Athlete Web  | `apps/athlete/src/shared/api/server-session.ts`                                                                                                | Live route gate rejects admin=true; session display validates legacy role enum. Notifications/new exercise pages and exercise catalog have direct role checks; inbox session and source-selection UI need review |
| Trainer Web  | `apps/trainer/src/shared/api/server-capability.ts`, `features/notifications/api/inbox.ts`                                                      | Rejects admin=true or missing Trainer capability; inbox rejects ADMIN role; keep server-side uncached proof and separate ownership checks                                                                        |
| Mobile       | `apps/mobile/src/features/auth/model/account-capabilities.ts`, auth-context, use-auth-lifecycle, private-data-lifecycle and notification inbox | All three booleans required; admin=true denies ordinary screens. Keep owner-bound data lifecycle, bearer/refresh separation, revocation and active workout protections                                           |
| Admin Web    | `apps/admin/src/shared/api/admin-session.ts`, `app/sign-in/page.tsx`, directory/detail views                                                   | Dedicated session inspection expects role=ADMIN; directory display/filter still uses legacy role enum; never substitute the ordinary account capability endpoint as Admin proof                                  |
| API client   | `packages/api-client/src/generated/schema.d.ts`                                                                                                | Generated ordinary role union and Admin session role literal differ; any future additive/versioned contract must update OpenAPI and generated client together                                                    |

**Decision pending:** review the semantic compatibility of the ordinary
admin boolean and legacy role DTO before introducing independent
capabilities. Do not return admin=true merely because staff membership
exists; existing clients would reject otherwise eligible ordinary users.
Do not globally flip admin=false or repurpose the flag without a documented
compatibility contract. Options include preserving a legacy ordinary
projection through coordinated account mapping or introducing a reviewed
versioned product-capability contract with client migration. Neither
option is selected by this inventory. Keep Admin session inspection and
staff permission evidence separate from ordinary DTOs.

## 4. Proposed implementation order and acceptance

| Slice | Deliverable                                                                       | Acceptance gate                                                                                                                                                      |
| ----- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R4e.1 | This source inventory, compatibility risks and sequence                           | Reviewed main; no runtime behavior change                                                                                                                            |
| R4e.2 | Owner-approved legacy identity mapping and explicit ordinary DTO/client semantics | Exact before/after role/profile/membership matrix; no automatic legacy privilege or personal access changes                                                          |
| R4e.3 | Canonical ordinary account eligibility contract and query/lock parity             | Unit and real PostgreSQL negative matrix, including stale role and approval, missing/inactive membership, suspension and deleted account; preserve R1–R3             |
| R4e.4 | Migrate ordinary resource and notification policies in bounded slices             | Actual endpoint foreign IDs, wrong owner, relationship transitions, grant revocation, concurrency, notification realm isolation; no public staff moderation shortcut |
| R4e.5 | Athlete/Trainer/Mobile/Admin contract and UI compatibility                        | OpenAPI diff, generated client, browser and mobile unit/E2E, legacy DTO compatibility, ordinary cookie/bearer vs Admin cookie; native-device acceptance separate     |
| R4g   | Coordinated activation only                                                       | R4d MFA/session/guard/resource authority, R4f audited lifecycle and explicit approved mapping, compatible binaries, staging proof and rollback fence                 |

The order is a proposed planning decomposition, not a declaration of
readiness or approval to activate any phase. The R4d.2c.2 implementation
gap, Admin MFA/recovery/step-up and resource authority migration remain
open. Do not activate an independent ordinary eligibility rule while
legacy role-based privileged paths can still authorize it incorrectly.

Minimum cross-product regressions: same identity and ordinary session
with an approved TrainerProfile plus staff membership; own Workout and
Trainer-owned program permitted only by independent ordinary capability;
wrong owner and foreign private resources denied; pending/revoked
membership cannot grant staff access; removal of Trainer approval does
not remove Athlete ownership; both cookie realms and bearer remain
isolated; no ordinary notification leak or client-side self-grant. Test
the pre-cutover legacy behavior as well as the future approved target.

## 5. Evidence limits

Source review and existing #361/R1–R3 tests provide a baseline, not new
runtime acceptance. At inventory time, exact main CI and Web / Integration
E2E were in progress ([CI](https://github.com/sauron9521/ovranto/actions/runs/47281164917),
[Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47281164832)).
Do not close #288, mark R4e complete or claim Beta readiness based on this
inventory. No new epic, duplicate issue, migration, grant or production
change.

## R4e.2 — mapping and DTO decision proposal

See [R4e.2 mapping proposal](ordinary-identity-mapping.md) for the recommended
future normalization of reviewed legacy ADMIN identities, preservation of
ordinary DTO semantics and the newly identified confirmed-factor ordinary
credential dependency. Owner approval and real account dispositions are
still required; no runtime or migration change. Existing password-only
MFA fences must remain intact.

## R4e.3a — existing ordinary capability contract parity

Reuse the existing ACCOUNT_CAPABILITIES_READER rather than introduce
a parallel capability engine or a new public DTO. The documented
contract remains the current legacy-compatible ordinary projection,
not staff authority or authentication. PostgreSQL regressions cover
all nine legacy role/profile combinations with absent, active,
demoted and revoked membership, plus pending inventory for legacy
ADMIN. Read and transaction-scoped write projections agree, including
the nonblocking variant when uncontended. Ineligible identities deny;
a contested TrainerProfile cannot be mistaken for a missing profile
and accidentally trigger the legacy TRAINER fallback. Staff membership
does not change these current projections.

This is pre-cutover regression evidence only, not an implementation
of the proposed normalization or a new ordinary credential lifecycle.
No role mapping, privilege change, schema or endpoint change. Actual
mapping requires explicit disposition; R4d.2c.2 and the confirmed-factor
ordinary authentication dependency remain open. Resource and client
migration require the coordinated security gates.

## R4e.3b — resource-level pre-cutover regression

Extend the existing PostgreSQL service/repository suites for personal
workouts and Trainer-owned program lifecycle. Staff membership creation,
role change and revocation must preserve ordinary ownership and must not
extend access to a foreign private resource. Independent Trainer approval
revocation still denies new program operations while preserving stored
history. These are synthetic resource-level fixtures, not authenticated
HTTP or real staff grant/revocation acceptance. Current eligibility
predicates, role mapping, permissions and credential checks are unchanged.
Other resource and client migration gates remain open.

## R4e.4a — ordinary notification query fragment consolidation

The existing program, trainer relationship and trainer review notification
predicates now share module-local ordinary participant/Trainer query
fragments. Retain the active, non-deleted, non-legacy-ADMIN condition,
current TrainerProfile approval and legacy profile-less TRAINER fallback.
Each call builds a fresh filter. No changes to event routing, source
status, relationship and owner constraints, USER/ADMIN inbox separation,
delivery locking or privileged review authority. This is behavior-preserving
preparation, not cutover. PostgreSQL regression checks ordinary invitation
visibility across synthetic staff lifecycle changes and still denies after
independent Trainer approval revocation. Remaining resource and client
migration gates are unchanged.

## R4e.4b — ordinary exercise query fragment consolidation

Exercise visibility, private program library and trainer access grant
owner lookups share module-local query fragments for the existing ordinary
owner and current Trainer eligibility. Each call builds a fresh filter.
The legacy ADMIN exclusion, independent approval and profile-less TRAINER
fallback are unchanged. Keep existing foreign ownership, explicit sharing
and relationship predicates, archive/source conditions, SQL row locks and
error contracts unchanged. Global catalog moderation is outside this
refactor and remains a coordinated Admin authority migration dependency.
No role mapping, credential, staff permission, API or schema changes.

## R4e.4c — program and relationship query preparation

Program ownership, assignment history/full reads and relationship
participant/full/dashboard reads now construct fresh module-local
ordinary eligibility fragments. The existing non-deleted active
non-legacy-ADMIN predicates, independent TrainerProfile approval and
profile-less TRAINER fallback are unchanged. No shared mutable
query-fragment objects between requests or participant branches.
Existing owner IDs, relationship states, restricted history, full
contact projections, raw SQL lock order and write capability checks
remain unchanged. This is pre-cutover refactoring; no new staff
authority, credential or identity mapping. Existing shape regressions
and new fresh-filter tests must pass in CI. R4d and the ordinary
confirmed-factor credential dependency remain open.
