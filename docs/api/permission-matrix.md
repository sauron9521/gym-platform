# API permission matrix: current implementation (#288)

This is a **source-backed inventory** of selected HTTP permissions as
reviewed on 2026-11-23, including the Admin catalog boundary in PR #633,
the live Trainer grant check in PR #634 and persisted-capability enforcement
of exercise creation in this PR. This is **not** a completed authorization
audit or a new permission engine. Source code and server-side policy checks
remain authoritative.

## Principal and object rules

| Actor                | Current account capability      | Authorized object scope                              |
| -------------------- | ------------------------------- | ---------------------------------------------------- |
| Guest                | None                            | Public exercise catalog and taxonomy                 |
| Athlete              | `athlete`                       | Own workouts, exercises and relationships            |
| Approved trainer     | `athlete` + `trainer`           | Own athlete history; own programs and active clients |
| Revoked trainer      | `athlete`, no `trainer`         | Own history; limited relationship cleanup            |
| Admin                | `admin`, not `athlete`          | Explicit admin operations; global exercise catalog   |
| Allowlisted operator | Admin + scoped admin permission | Admin-purpose session and audited privileged route   |

Capabilities are derived from the **current persisted account**, not a JWT role
claim: [account policy](../../apps/api/src/core/accounts/policies/account-capabilities.policy.ts).
An `ATHLETE` may also have an active TrainerProfile; a legacy `TRAINER` without
a profile retains compatibility. A revoked TrainerProfile overrides the legacy
role. `ADMIN` is not a general-purpose override for private Athlete data.
The `SUPERADMIN_USER_IDS` allowlist currently grants explicit elevated
administrative permissions; it does not create a separate automatic
`SUPERADMIN` role.

## Endpoint x capability x ownership

| Method / route group              | Permission / object predicate              | Enforcement                      |
| --------------------------------- | ------------------------------------------ | -------------------------------- |
| `GET/PATCH /users/me*`            | Own authenticated account                  | Users service + account ID       |
| `GET /users/me/capabilities`      | Own current capability snapshot            | Users service                    |
| `GET/POST/PATCH /workouts*`       | Athlete capability + own `athleteId`       | Workout service + repository     |
| `GET /exercises*`                 | Guest: global; account: owner/share policy | Exercise visibility SQL          |
| `GET /exercises/:id`              | Same visibility predicate as list          | Exercise `findById`              |
| `POST /exercises`                 | Live capability + optional explicit scope  | Exercise source policy           |
| `PATCH/DELETE /exercises/:id`     | Own custom or Admin-managed global only    | Management SQL + policy          |
| `/exercises/:id/trainer-access*`  | Explicit owner-controlled Trainer grant    | Trainer access service           |
| `/trainer-athletes*`              | Current participant + relation ownership   | Relationship service + SQL       |
| `GET /trainer-dashboard*`         | Current trainer + active client scope      | Dashboard service                |
| `/training-programs/:programId*`  | Active trainer + owned program             | Program access service           |
| `/training-programs/assignments*` | Athlete self or authorized trainer side    | Assignment read/write policy     |
| `GET /admin/users*`               | Admin-purpose cookie + `accounts.read`     | Origin/purpose/permission guards |
| `/admin/trainer-applications*`    | Admin-purpose cookie + `accounts.manage`   | Origin/purpose + service policy  |

The table groups related routes; each mutation still has its own state and
ownership requirements. For example: program draft mutation requires a **DRAFT**
version owned by the trainer; assignment creation requires a **PUBLISHED**
version and an **ACTIVE** relationship; the assigned Athlete alone completes
an assignment; relationship `accept`/`decline` require the recipient;
`cancel` requires the initiator. Former trainers only receive restricted
relationship/assignment projections after revocation. See
[Workout policy](../../apps/api/src/core/workouts/policies/workout-access.policy.ts),
[TrainerAthlete service](../../apps/api/src/core/trainer-athlete-relationships/services/trainer-athletes.service.ts)
and [Program access](../../apps/api/src/core/training-programs/services/training-program-access.service.ts).

## Explicit denies and priority risks

1. **Admin cannot enumerate private exercises.** `GET /exercises` and
   `GET /exercises/:id` use `source = GLOBAL` for `ADMIN`, not an
   unrestricted `{}` predicate. Admin remains able to create/manage
   **global** exercises. A future private-content moderation workflow
   requires a distinct, audited permission and purpose, never a role-wide
   bypass.
2. **Foreign custom exercises are not writable.** A foreign custom ID returns
   `404`, while a known global ID returns `403` to a non-admin writer.
   This distinction follows the existing anti-enumeration policy.
3. **No role-based Trainer escalation.** Workout and program/relationship
   flows use current account capabilities; Trainer work must not become
   available through stale role claims, inactive profiles or an Admin cookie.
   Exercise eligibility in Training Program Builder now uses the same fresh
   Trainer capability check, so an approved `ATHLETE`-role trainer can select
   global and own `TRAINER_CUSTOM` exercises, but a revoked legacy Trainer
   cannot select even a global exercise. Foreign and private Athlete exercises
   remain unavailable, and program draft ownership checks still apply.
4. **Live Trainer approval on exercise reads.** Shared Athlete exercises
   require an unrevoked grant, an `ACTIVE` collaboration, and currently active
   TrainerProfile (or a legacy `TRAINER` without a profile), all checked in the
   SQL read predicate. This protects against a revoked profile after the initial
   capability lookup. A legacy `TRAINER` also retains access to its own private
   `ATHLETE_CUSTOM` exercises. **Creation is now capability-checked** against
   the current account: `ADMIN` needs Admin capability for `GLOBAL`,
   `TRAINER` needs active Trainer capability for `TRAINER_CUSTOM`, and
   revoked legacy trainers fall back to `ATHLETE_CUSTOM`. The legacy role
   remains **only a default source preference**, not an authorization grant.
   Approved `ATHLETE`-role trainers still create personal exercises by
   default; `creationScope: "TRAINER"` explicitly creates `TRAINER_CUSTOM`
   only with current Trainer capability. `creationScope: "ATHLETE"` explicitly
   creates personal exercises, including for approved legacy `TRAINER` users.
   Invalid scopes fail schema validation; revoked Trainer scope returns
   `403` without a fallback write, and Admin cannot select personal scopes.
   Legacy clients omitting `creationScope` preserve their existing default.
   See the completed cross-product matrix [#361](https://github.com/sauron9521/gym-platform/issues/361).
5. **Admin session isolation.** The privileged Admin directory and Trainer
   review routes require an admin-purpose cookie and server-side permission,
   not merely a regular bearer token. Basic `ADMIN` does not imply
   `admin.accounts.read` or `admin.accounts.manage`.

## Verification and remaining acceptance

This PR adds optional `creationScope` to exercise creation, with strict
Athlete/Trainer capability checks, public schema validation, unchanged legacy
defaults, generated OpenAPI/client types and HTTP/PostgreSQL revocation tests.
The prior SQL-time trainer read eligibility is retained. Adding an exercise
to a program draft now takes a transactional User row lock plus an optional
TrainerProfile row lock, then reuses the canonical persisted Trainer
capability policy before its nested write. A PostgreSQL regression exercises
a stale positive preflight while a revocation transaction holds the rows;
the write must fail after the revocation commits. Direct exercise creation
now similarly re-evaluates the canonical source/visibility policy under
transactional User/Profile locks, disallowing stale Trainer and Admin writes
and rejecting an implicit source change after revocation. The PostgreSQL
regression covers a stale approval while a revocation transaction holds the
account row. Other write paths, including program set/workout edits,
publication, exercise updates/archives, and cross-account fuzzing still
need review under
[#288](https://github.com/sauron9521/gym-platform/issues/288).
[#361](https://github.com/sauron9521/gym-platform/issues/361) is already closed;
do not reopen or duplicate its completed cross-product matrix.
**Keep #288 open**, and do not treat CI as production security approval.

## Atomic exercise management writes (#288)

`PATCH /exercises/:id` and `DELETE /exercises/:id` retain their existing
object ownership/source predicates: foreign custom exercises return `404`,
while a non-admin attempting to modify a global exercise receives `403`.
After the initial read and validation, the repository now runs each mutation
in a transaction with a fresh account capability check **under the same
User/Profile row locks** used by exercise creation. Moderation, account
suspension, and role promotion/demotion must serialize before or after the
actual UPDATE/soft archive, rather than granting writes based on a stale
session role.

Former trainers retain Athlete access to **their own** trainer/custom
exercises after Trainer approval revocation; a suspended account or one
promoted to Admin cannot use a stale Athlete session to write personal data.
No extra private-catalog visibility, migrations, endpoints, or response-shape
changes are introduced. A PostgreSQL integration regression holds an
uncommitted Admin demotion and asserts that both UPDATE and archive are
denied without any mutation.

## Atomic training program set writes (#288)

Draft set creation, update, deletion and reorder retain the service-level
editable-draft and owner checks. The repository now also uses the existing
Accounts write-capability contract inside each write transaction, before
the conditional version update. Current Trainer eligibility is checked under
User/Profile row locks, and the draft predicate includes its Trainer owner.
Reorder additionally proves the workout/exercise ancestry before directly
updating child positions. The existing two-phase ordering, nested mutation
constraints, HTTP contract and schema are unchanged.

The PostgreSQL regression
`test/integration/training-programs/training-program-set-capability.integration.e2e-spec.ts`
covers a permitted edit, all four denied writes after revocation, foreign
ancestry, and an edit whose positive preflight races an uncommitted revocation.
The denied writes preserve the original set data and draft timestamp.
This is one bounded #288 slice; exercise update/delete/reorder, workout edits,
publication and the remaining permission-matrix review are not accepted by
this change.

## Atomic training program exercise management writes (#288)

Exercise addition to a draft already uses the Accounts transaction-locked
Trainer capability check. Exercise update, removal and reorder now use
the same check before the owned draft write. The conditional version
update includes the Trainer owner, and reorder proves that the workout
belongs to the selected draft before changing child positions.
The service-level capability, editable-draft and nested ownership checks
remain in place. Existing snapshots, ordering semantics, error mapping,
HTTP contracts and schema remain unchanged.

The PostgreSQL regression
`test/integration/training-programs/training-program-exercise-capability.integration.e2e-spec.ts`
covers denied mutations after revocation, foreign owner and workout
ancestry, authorized reorder, and concurrent revocation after a positive
service preflight. It checks that denied writes preserve the draft and
its children. The publication integrity regression still rejects changes
to published versions. Workout editing, publication authorization and
the broader permission matrix remain separate review slices of #288.

## Atomic training program workout writes (#288)

Draft workout creation, update and deletion now use the existing Accounts
write-capability check under User/Profile row locks before the nested
version mutation. The conditional draft update includes the Trainer owner;
the existing nested update/delete scopes retain workout ancestry. Service
preflight, week-duration validation and nested data semantics are unchanged.
A disconnected nested delete (Prisma P2017) maps to the same conflict as
a missing draft (P2025). The HTTP contract and schema remain unchanged.

The PostgreSQL regression
`test/integration/training-programs/training-program-workout-capability.integration.e2e-spec.ts`
covers all three denied mutations after Trainer revocation, foreign owners
and workout IDs, successful owned writes and concurrent revocation after
positive preflight. It verifies that denied writes preserve the draft and
its nested exercises and sets. Together with the prior exercise and set
slices, this covers transaction-locked Trainer capability for the nested
draft editing operations. Program lifecycle/publication, assignment and
other permission-matrix operations remain independently reviewable.

## Atomic training program creation and archive (#288)

Initial program/draft creation and program archival now use the existing
Accounts write-capability check inside the write transaction. The User
and TrainerProfile locks serialize both operations with Trainer capability
revocation. Archival retains the owned, non-archived program predicate;
initial creation retains the atomic nested first-draft write. Unused
generic repository create/update methods have been removed so these
operations have explicit, protected write entrypoints.

The PostgreSQL regression
`test/integration/training-programs/training-program-crud-capability.integration.e2e-spec.ts`
covers successful creation and archival, foreign owner rejection,
duplicate archive rejection, denied writes after revocation and concurrent
revocation after a positive service preflight for both operations.
Denied mutations preserve the program and its initial draft.
Version cloning, draft metadata changes, publication, assignment and
archive-versus-edit state races remain separate review slices of #288.

## Atomic creation of the next training program draft (#288)

Cloning the latest published version now acquires the existing Accounts
Trainer capability lock before the parent program row lock. The parent
lock includes the owner and non-archived predicates. Existing draft
uniqueness, snapshot copying and publication/version numbering remain
unchanged. The service passes the authenticated actor ID to the command.
The real AppModule lifecycle suite covers denied foreign and revoked
Trainer clones, an authorized clone, archived and duplicate draft
rejection, and concurrent revocation after a positive service preflight.
Draft metadata editing, publication and assignment remain separate #288
review slices.

## Atomic training program draft metadata writes (#288)

Draft title, description and duration changes recheck Trainer capability
under the Accounts User/Profile locks in the write transaction. The final
update requires an owned, non-archived program and a draft version. Numeric
duration changes still lock the version before checking scheduled workout
weeks. The PostgreSQL lifecycle suite covers permitted edits, foreign and
archived program rejection, and revocation after a positive preflight.
Publication and assignment remain separate #288 review slices.

## Atomic training program publication (#288)

Publication repeats the Trainer capability check under the Accounts
User/Profile locks before taking the draft lock. The draft must belong to
the authenticated Trainer, and the final program update requires the
same owner and a non-archived program. Locked draft-content validation
and exercise availability checks remain in the publication transaction.
PostgreSQL tests cover foreign ownership and concurrent revocation after
positive service preflight. Assignment and the broader matrix remain
separate #288 review slices.

## Active-account checks for training program assignments (#288)

Assignment creation requires both the Trainer and Athlete accounts to be
active when persisted capabilities are read under the participant locks.
Trainer-side cancellation requires an active Trainer under its account
lock. Athlete-side completion requires an active Athlete under the joint
assignment and account lock. PostgreSQL coverage verifies that a suspension
committed while completion waits on the account lock leaves the assignment
active and its completion timestamp empty.

## Active-account checks for assignment reads (#288)

Both assignment read predicates require the requesting participant's account
to be active. The rule applies to Athlete and Trainer list rows, pagination
totals, full details and the restricted history fallback. An active participant
retains access under the existing ownership and relationship rules when the
other account is suspended. An active Trainer whose approval was revoked
retains the existing restricted history view.

## Current Trainer capability for owned program reads (#288)

The Trainer program list and direct program detail apply ownership and the
current active Trainer predicate in the database query, in addition to
the existing service preflight. The list applies the same filter to rows
and pagination totals. A revocation between preflight and query yields
an empty list or a not-found detail, rather than returning private data.
The existing active-profile and legacy profile-less Trainer semantics are
preserved, with suspended, deleted and Admin accounts excluded.
Version-specific reads are a separate follow-up; assignment history rules
and write-time locks are unchanged.

## Current Trainer capability for version reads (#288)

The Trainer version list, published version cursor list and version detail
repeat the current owner and active Trainer predicate in the version query.
The publication preflight uses the same predicate for its version lookup.
The initial program access check, ordering, cursor behavior, assignment
history and transaction-time write locks remain unchanged. A revocation
between the program lookup and version query returns no rows or not found.

## Current Trainer capability for draft editor preflight (#288)

The editor checks the current active owner in both the parent program lookup
and the compact version tree lookup used by workout, exercise and set edits.
The next-draft existence check also requires the current active owner, so an
approval revoked after the parent check cannot expose draft existence.
Initial denial, archived/published conflict handling for authorized owners,
and transaction-time write locks remain unchanged. PostgreSQL coverage
exercises revocation at both editor read boundaries and during clone preflight.

## Active participant checks for relationship reads (#288)

The relationship list (including pagination totals), full contact detail
and restricted trainer history require the requesting account to be active,
non-deleted and non-Admin at query time. Trainer-only lists additionally
require current Trainer approval. The general participant list and restricted
cleanup/history remain available to an active participant after Trainer
approval is revoked; athlete-owned history remains unchanged. A suspension
committed after preflight but before the read yields an empty list or
not found. Dashboard aggregates and invitation mutations are separate slices.

## Active account checks for Trainer Dashboard metrics (#288)

Overview counts and individual client progress share one live relationship
predicate requiring current Trainer approval and active, non-deleted,
non-Admin accounts on both sides. Every aggregate and client lookup applies
the same scope, so suspension or revocation after the preflight returns
zero overview counts or indistinguishable not found for client progress.
The existing three-query bounds, time window, tenant ownership and
relationship history rules remain unchanged. This affects dashboard
visibility only; no relationship, assignment or workout is modified.

## Transaction-scoped invitation eligibility (#288)

Invitation creation and acceptance share a transaction-scoped participant
check: lock both account rows in stable ID order, then the existing Trainer
profile, and read only active, non-deleted accounts with the required
capabilities. Acceptance first locks the pending relationship to serialize
competing transitions. A suspension or revocation committed before the
account/profile locks are acquired prevents the write and its outbox event.
Decline, cancellation and termination are separate cleanup operations and
are not changed here.

## Transaction-scoped relationship cleanup actor (#288)

Decline and cancellation lock the pending relationship and verify the
actual initiator/recipient and current active participant before writing.
Termination locks the relationship and active assignments before checking
the requesting account under a row lock. A suspended, deleted or Admin
actor cannot mutate state or emit transition events. An active former
Trainer may still close a relationship without current Trainer approval;
the counterpart does not need to remain eligible for cleanup.
Trainer-side results retain the restricted projection. Assignment and
exercise cleanup remain in the existing atomic termination transaction.

## Current requester checks for relationship-derived exercise access (#288)

The relationship exercise-context queries require the requesting account to
be active, non-deleted and non-Admin, with current Trainer approval for
trainer-side access. The final cross-account exercise visibility predicates
repeat the corresponding requester checks along with the existing active
relationship and explicit grant predicates, so a stale context cannot
restore access after suspension or revocation. Existing collaboration
rights of an active athlete are not removed solely because their trainer
is suspended or revoked. Self-owned exercise and historical workout
semantics are unchanged.

## Current account checks for owned exercise reads (#288)

Owned Athlete and Trainer custom exercises require the owner's account to
remain active, non-deleted and non-Admin in the final visibility predicate.
The same predicate applies to catalog list rows, pagination totals, detail
and workout exercise selection. Active former Trainers retain their own
custom exercises after approval revocation; stale sessions of suspended
or promoted Admin accounts cannot reveal them. Public catalog visibility,
cross-account collaboration rules, and transaction-scoped write checks
remain unchanged.

## Current owner checks for exercise sharing management (#288)

Grant and revoke require the owner to remain active, non-deleted and
non-Admin under an account row lock until the grant write commits.
The lock uses FOR SHARE SKIP LOCKED after the existing resource locks:
account contention denies the operation rather than adding a reverse
blocking dependency to account-first exercise/workout writes.
Inaccessible or contended owner operations return the existing not-found
result. The list query repeats ownership, archive and active-account
conditions in its final grant query. Existing HTTP role selection and
recipient eligibility policy are unchanged; revoke remains idempotent
and can clean up grants to a former trainer.

## Current recipient and owner capabilities for exercise sharing (#288)

The sharing service checks current Athlete capability rather than the legacy
session role. Active legacy Trainers can manage their own Athlete exercises;
foreign resources return 404, and accounts without Athlete capability cannot
manage sharing. Grant additionally locks the current recipient account and
existing TrainerProfile without waiting on contested rows, then derives
Trainer capability from the locked state. A skipped existing profile is
never treated as legacy profile-less approval. Denials use the existing
relationship-conflict result. Existing grants remain visible to their owner
for cleanup and can be revoked even when recipient approval is absent.

## Current account checks for personal workout reads (#288)

Personal full and summary lists, pagination totals, detail and completed
export require a current active, non-deleted, non-Admin Athlete account
in the SQL predicate after the existing capability preflight. Idempotency
metadata and replay detail are scoped by the same owner predicate.
Legacy Trainers retain personal workout history while eligible as Athletes.
A suspension or Admin promotion between preflight and query yields empty
lists or a not-found detail/export; existing write-time authorization is
unchanged. This is a bounded follow-up, not final #288 acceptance.

## Transaction-scoped invitation recipient (#288)

Acceptance now carries the authenticated actor ID into the repository.
The locked pending relationship must contain that actor as the recipient,
not the initiator; an invalid initiator or foreign actor fails closed
before participant locks, status changes or outbox publication.
The existing participant eligibility checks, conditional update and
transactional notification remain in place. Both invitation directions
are covered by repository and PostgreSQL regressions. Existing service
preflight and HTTP contract are unchanged.
