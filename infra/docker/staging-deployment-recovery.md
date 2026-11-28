# INF09b.4a — deployment failure and runtime rollback policy

This advisory policy implements the conservative subset of the approved
[S06 reliability strategy](../../docs/product-strategy/s06-production-reliability-v1.md)
and [release management strategy](../../docs/product-strategy/release-feature-management-v1.md).
It does not add a persistent-host deployment runner or execute rollback.
The existing API-only [two-release rehearsal](../../docs/operations/staging-two-release-rollback.md)
remains unchanged. Full-stack compatibility evidence is a separate gate.

## Failure decisions

| Failure boundary                                                                    | Required decision                                                                                       |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Preflight or dependency failure, confirmed unchanged DB, healthy integrity/security | Stop rollout; preserve existing runtime without replacement.                                            |
| Migration failure, unknown DB state, integrity/security incident or unknown health  | Freeze; assess actual database/data/security state. Do not infer that failed migration changed nothing. |
| API, frontend or post-cutover failure                                               | Stop; require exact verified release pair, current schema/data compatibility and backup evidence.       |
| Compatibility confirmed but no explicit owner approval                              | Await owner review; do not switch runtime.                                                              |
| Matching evidence and owner approval                                                | Eligible for manual runtime-only rollback review; recheck current conditions before acting.             |
| Missing, inconsistent or stale evidence                                             | Freeze; use maintenance, safe feature disable or reviewed forward fix as appropriate.                   |

Never run automatic reverse migrations, reset, destructive cleanup or
database restore as application rollback. Database disaster recovery
is a different owner-authorized incident procedure. No automatic
runtime rollback is enabled by this slice. The approved strategy allows
a later pre-authorized, independently rehearsed and bounded automatic
runtime rollback policy; that is not implemented here.

## Advisory classifier

`scripts/deployment-recovery-policy.mjs` exports a pure classifier.
It accepts a failure stage, independently assessed integrity/security
and database state, exact previous/target full-stack release identities,
verification and backup assertions, observed database fingerprint,
matching compatibility evidence and owner approval. Release identities
bind both source commits and all six component-specific digest references
(including the migration image). The two releases must be distinct.
The compatibility evidence must refer to the exact pair and observed
database fingerprint, with previous runtime on the observed schema,
critical read/write and client compatibility checks passed.

These are assertions, not independent evidence verification. A future
collector must establish the exact verified release identities, source
lineage, current schema and migration ledger, actual data compatibility,
backup/recovery evidence, evidence freshness, security/integrity health
and auditable owner approval. The 64-character fingerprint is only an
opaque SHA-256 binding in this contract; its canonical collection and
comparison remain future work. A matching hash alone does not prove data
compatibility. No boolean or classifier output grants deployment authority.
The classifier returns an advisory action and fixed reason only; all
automatic rollback, restore, rollout continuation and production approval
fields are false.

## Required next evidence

The [release-pair preparation](staging-release-pair.md) implements the
verification and same-project model contract; actual runtime and data
compatibility evidence remain pending.

- Verify two independently signed, distinct full-stack releases on main
  lineage, with current artifacts and security evidence.
- Use a single disposable authenticated dependency project. Establish a
  previous-release synthetic authenticated read/write baseline and backup,
  apply the target forward migration once, and verify previous runtime
  compatibility with the new schema.
- Verify target runtime and client paths, then replace only application
  runtime images with the previous verified set. Retain PostgreSQL schema
  and data, Redis security state and avatar storage. Recheck critical
  reads/writes and supported client contracts; record exact release and
  schema identities and failure boundaries.
- Test interruption and failure handling without claiming production
  availability or recovery objectives.

On 2026-11-28, the [integrated signed run](https://github.com/sauron9521/gym-platform/actions/runs/46183171872)
passed all single-release runtime stages. Evidence is recorded in
[issue 351](https://github.com/sauron9521/gym-platform/issues/351#issuecomment-7244879947).
Only one successful full-stack publication was present at review.
A second approved candidate and successful publication are needed before
the actual two-release rehearsal. Do not substitute mutable tags or
API-only images.

## Offline tests

```sh
pnpm exec vitest run --config vitest.config.mts scripts/deployment-recovery-policy.test.mjs
```

Tests cover failure stage, ambiguous database state, security/integrity,
exact release pairing, compatibility evidence binding, strict owner
approval and invariant denial of automatic rollback/restore/continuation.
They use synthetic evidence only. No actual rollback, migration,
server provisioning or production/Beta GO is performed.
