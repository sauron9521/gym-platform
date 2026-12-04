# R4e.2 — Legacy identity mapping and ordinary API compatibility (decision proposal)

- Baseline: [main aade01d2](https://github.com/sauron9521/ovranto/commit/aade01d2cba5ee7a6dbd26eec28ecc3b51bc7af7) (#1303), 2026-12-04.
- Ownership: #288 / #380, coordinated with #290, #294, #293 and #948.
- Status: **PROPOSED — owner approval required.** No account mapping or new permissions applied; no runtime implementation.
- R4d.2c.2 issuance and rotation remains blocked/incomplete; no change to the existing MFA or authorization boundaries.

## 1. Recommended direction

Keep the single User identity, existing User IDs, ordinary API DTO shape,
and separate persisted staff membership. At a coordinated future cutover,
normalize explicitly reviewed legacy ADMIN identities to an ordinary
ATHLETE role. Preserve independently approved TrainerProfile records and
the existing TRAINER compatibility path. Do not introduce an extra User,
a new product role engine, or a fourth legacy role.

The alternative is a versioned ordinary capability endpoint while retaining
legacy ADMIN role indefinitely. It would require parallel resource predicates,
client migrations, and compatibility rules for role-based actions, and would
leave legacy role coupling longer. Prefer the reviewed mapping approach for
this monolith, subject to acceptance and owner approval. If the mapping
cannot safely preserve data and client behavior, keep legacy isolation and
revisit the versioned alternative rather than weakening the boundary.

The mapping is a future coordinated transition, not a runtime fallback,
automatic migration backfill, public profile operation or user self-grant.
No decision about a particular real account can be made from repository code.

## 2. Proposed mapping matrix

The table describes the ordinary product projection, **not** staff authority.
All private access also requires a valid ordinary credential, current active
identity, ownership/relationship and applicable resource authorization.

| Existing state                                                           | Proposed ordinary role               | Athlete / Trainer / legacy admin boolean                             | Staff treatment                                                        |
| ------------------------------------------------------------------------ | ------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Active ATHLETE, no active TrainerProfile                                 | ATHLETE unchanged                    | true / false / false                                                 | Unchanged; membership independently evaluated                          |
| Active ATHLETE, active TrainerProfile                                    | ATHLETE unchanged                    | true / true / false                                                  | Unchanged                                                              |
| Active TRAINER, active or absent TrainerProfile                          | TRAINER unchanged                    | true / true / false                                                  | Preserve profile-less legacy fallback; no new approval                 |
| Active TRAINER, inactive TrainerProfile                                  | TRAINER unchanged                    | true / false / false                                                 | Unchanged                                                              |
| Reviewed active ADMIN, no active TrainerProfile                          | ATHLETE                              | true / false / false                                                 | Only separately approved current membership can supply staff authority |
| Reviewed active ADMIN, active TrainerProfile                             | ATHLETE                              | true / true / false                                                  | Existing independent approval only; owner must verify it               |
| ADMIN with missing, pending, revoked, ambiguous or mismatched membership | No automatic mapping                 | Current behavior remains until explicit disposition and safe cutover | No implicit grant or regrant; reconcile each record                    |
| Suspended or soft-deleted identity                                       | No automatic mapping or reactivation | No authorized private product access                                 | Ineligible; preserve audit and historical ownership                    |

For an active legacy ADMIN who should lose staff rights entirely, a
separate explicit owner disposition must specify both staff revocation/
non-assignment and ordinary eligibility. Do not automatically reactivate
revoked membership or treat non-assignment as proof of approval. Mapping
must not infer a TrainerProfile from a legacy ADMIN role or staff role.
A legacy ADMIN without confirmed independent Trainer approval maps to
ATHLETE only if explicitly approved.

Membership grant, revocation, role change and epoch change are independent
of ordinary User.role. The mapping must preserve IDs, credentials under
existing credential policy, workouts, program ownership, relationships,
exercise authorship, profiles, preferences and immutable audit/receipt
evidence. It must not change resource owner IDs or resurrect suspended
or deleted users. Review any historical private resource owned by a legacy
ADMIN before allowing ordinary access.

## 3. Contract recommendation

| Surface                                            | Proposed compatibility rule                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /users/me` and existing ordinary account DTOs | Preserve ATHLETE/TRAINER/ADMIN enum and exact existing response shapes during transition; after an approved identity mapping, return the actual normalized ordinary role. Do not synthesize staff roles or expose membership epoch in this DTO.                                                                      |
| `GET /users/me/capabilities`                       | Preserve exact three booleans and current legacy-exclusive meaning of admin for unmapped legacy accounts. A mapped ordinary identity returns the same projection as its ordinary role/profile peers, independent of staff membership. Do not globally force admin=false or return admin=true for membership holders. |
| `GET /auth/admin-session`                          | Keep the dedicated session verification DTO distinct from ordinary account data. The existing role=ADMIN literal is a compatibility marker for the Admin session response, not a User.role claim. It must follow verified current Admin authority; do not reuse it as a product credential.                          |
| Admin directory and staff lifecycle                | Distinguish ordinary role/profile from staff role/status and actual permissions. Current role filters and labels are legacy account fields; review an explicit separate staff projection/filter before normalization. Do not silently redefine existing filters.                                                     |
| Athlete / Trainer / Mobile                         | Existing admin exclusion remains a compatibility guard, not proof of authorization. Review direct role checks, creation defaults and cached account DTOs before cutover. Staff membership must not cause ordinary UI eviction or allow ordinary clients to enter Admin.                                              |
| OpenAPI and generated client                       | No shape or semantic change in this proposal. If future changes require new fields/endpoints, review contract and compatibility explicitly; regenerate through the existing pipeline, never hand-edit generated schema.                                                                                              |

Retain the current role enum for adjacent-client compatibility. Its
eventual removal and retirement of profile-less legacy TRAINER fallback
are separate, evidence-based cleanup decisions. No hidden conversion of
legacy TRAINER default exercise creation behavior.

## 4. Newly identified dependency: ordinary credentials with confirmed MFA

The accepted identity model requires a person to use Athlete/Trainer and
Admin with separate session realms. The present confirmed-factor
password-only fence is identity-scoped, not limited to Admin:

- `common/auth/password-only-owner.filter.ts` denies accounts with a
  confirmed factor in password-only contexts.
- `core/authentication/stores/prisma-session.store.ts` and
  `prisma-token.store.ts` apply the filter to credential reads and enforce
  the owner-locked issuance assertion.
- `core/accounts/repositories/users.repository.ts` applies the filter to
  JWT authentication reads; `JwtAuth` resolves current identity via
  UsersAuthFacade. Account deletion requests also use the password-only
  owner filter and remain coordinated with #948.
- Admin MFA enrollment/confirmation and replacement use identity-level
  authInvalidatedAt and credential revocation. The regression suite
  `test/integration/auth/admin-mfa-enrollment.integration.e2e-spec.ts`
  explicitly verifies rejection of existing and new password-only
  credentials for confirmed factors even with MFA disabled.

Therefore the proposed product projection alone does not establish a
usable ordinary session for an MFA-enrolled staff identity. This is a
blocking acceptance dependency for concurrent product access. Preserve
the confirmed-factor fence and existing regression; do not remove the
filter, exempt mapped staff users, weaken factor requirements, reuse an
Admin cookie in ordinary routes, or issue password-only credentials to
circumvent it. A separately reviewed ordinary-realm MFA-compatible
authentication lifecycle is required before enabling concurrent access.
The detailed implementation remains with Authentication/security work;
no new credential mechanism or implementation is authorized here.

Acceptance must include actual ordinary Web cookie and Mobile bearer/
refresh for a confirmed-factor identity under the approved ordinary
authentication policy, alongside independent Admin proof and staff
revocation; missing/invalid factor proof, wrong realm, recovery-only,
replay, suspension, credential invalidation and unsupported old clients
must fail closed. No actual MFA issuance or rotation is implemented or
tested in this design PR.

## 5. Mapping review and release prerequisites

- Restricted operator review of existing legacy ADMIN identity, active
  TrainerProfile, membership lifecycle/role, configured operator
  mapping, relevant historical ownership and approved disposition.
  Bind the review to the environment/database and fresh snapshot.
  Never publish real account identifiers or credential data in a PR.
- Preserve current reconciliation and immutable bootstrap evidence.
  The present reconciliation policy explicitly reports
  MEMBERSHIP_WITHOUT_LEGACY_ADMIN and ACTIVE_MEMBERSHIP_MISMATCH, and
  treats revoked records as blockers. Normalized non-ADMIN staff will
  intentionally differ from that pre-cutover inventory. The existing
  bootstrap/reconciliation path is not a post-cutover grant mechanism;
  a reviewed phase-specific operational report and retirement plan
  must exist before mapping. Do not suppress pre-cutover mismatches.
- Resolve R4d Admin session/permission authority (including outstanding
  issuance, MFA lifecycle, step-up and resource gates) and R4f audited
  assignment/revocation/last-Super-Admin protection. Review shared exercise
  catalog moderation and all legacy operator role predicates. Complete
  the ordinary-realm credential dependency above.
- Validate all affected legacy client behavior, active workouts and
  native-device session lifecycle. Use fresh staging credentials, verify
  no cross-realm leakage, preserve ordinary ownership, and explicitly
  review old client failure behavior.
- Maintenance cutover with approved account-specific mapping, backup/
  restore evidence, drained incompatible runtime and writer versions,
  and transaction/audit evidence; no role normalization while a legacy
  authorization path can confer or restore administrative rights.
  Rehearse the procedure in staging; production requires separate explicit
  approval. Old binaries cannot be rolled back if they could reintroduce
  legacy authority or weaken credential checks.

This is a design and acceptance checklist, not an executable migration
or an approval receipt. Exact transaction implementation, audit schema,
operator runbook, and cutover authorization remain later reviewed work.

## 6. Decision and acceptance status

Owner to explicitly approve or revise the recommended mapping/DTO
semantics, including legacy ADMIN ordinary eligibility. A documentation
merge alone does not approve real mappings, grant staff access or
authorize production actions. R4e.3 may prepare non-authorizing
contracts and test evidence after the decision; runtime activation
remains gated. Keep #288 open and preserve #361's completed bounded
compatibility scope.

At review, baseline [CI](https://github.com/sauron9521/ovranto/actions/runs/47282047169)
and [Web / Integration E2E](https://github.com/sauron9521/ovranto/actions/runs/47282047242)
were in progress. Source inspection only; no actual environment
inventory, migration, real MFA proof or new runtime acceptance.
