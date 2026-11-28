# INF09b.4b.3 — manual signed integrated runtime rollback rehearsal

This manual GitHub-hosted rehearsal uses two distinct full-stack releases
in one disposable project. It is not an incident-time rollback command,
persistent staging deployment, or production approval. The previous
single-release and API-only rehearsal workflows remain available.

## Operator inputs

After review and merge, select **Manual signed integrated two-release
rollback rehearsal**, main, and explicitly confirm
`REHEARSE_SIGNED_FULL_STACK_ROLLBACK`. The default refuses execution.
Supply previous and target source SHA, release run ID, publisher SHA and
publish run ID. Both must be successful approved main publications, with
available signed artifacts. The previous commit must precede the target
on the same lineage. Each complete set of six exact image references
must independently pass the existing verifier. There is only one
successful full-stack publication at the 2026-11-28 review; build and
publish a second reviewed candidate before dispatching this workflow.

## Ordered acceptance

1. Verify both releases and validate both same-project Compose models.
   Only application/migration references may differ. Pull the pinned
   dependency images; start the authenticated dependencies once.
2. Apply the previous migration image once. Start previous API and four
   web applications; check exact running image identities, readiness,
   compiled authenticated SMTPS and web routes/API rewrites.
3. Reuse the functional smoke contracts to register and authenticate a
   synthetic account, write a decimal profile value and rotate its
   refresh token. Seed the continuity marker row, Redis key and media
   file via the API container's mounted avatars volume. Verify the private
   database dump checksum and table of contents.
4. Apply the target migration image once while the previous runtime is
   still running. Check unchanged dependencies, forward migration ledger,
   preserved markers, previous API/web routes and authenticated profile.
5. Replace only the five runtime services via explicit no-deps recreation
   with the target digest set. Verify their identity, readiness, routes,
   refresh token continuity and authenticated profile read/write. Write a
   different decimal weight on the target. Check schema fingerprint,
   retained markers and backup again.
6. Only after all preceding stages pass, perform the explicitly requested
   test rollback to the previous runtime set. Never run its migration
   image again. Check that the previous runtime can read the target-written
   value using the same refresh family, the target schema fingerprint is
   unchanged, and PostgreSQL/Redis/media markers and dependency identities
   survive. This is a planned rollback test, not automatic recovery after
   failure.
7. Remove only the random fixture project and volumes, including the
   private dump. A failed stage stops the sequence; cleanup failure fails
   the run. Do not accept a partial log as a successful drill.

The HTTP adapter executes inside the API container against localhost; no
published ports or external endpoints. Synthetic password/token values are
held in memory and captured subprocess arguments/output may be visible
to the privileged ephemeral Docker runner, but are not printed or
uploaded. The normal legacy functional smoke retains only the refresh
token in its private state file. Media is a synthetic file marker, not an
avatar-upload journey. SMTP registration uses a synthetic email address
outside the strict mail allowlist; the existing functional contract accepts
the documented verification-email retry status.

## Evidence and limits

The ten new offline orchestration tests cover authorization, verified
model preparation, exact migration/runtime sequence, target-write
continuity, failure stop, configuration drift and manual workflow scope.
They use simulated HTTP and Docker adapters; existing real dependency
and Compose fixtures remain separate. Actual signed two-release execution
is pending. The runner does not establish all supported client
compatibility, all business workflows, real backup restore or production
security/integrity/incident evidence. No production rollback policy GO
is inferred from this deliberately planned test. Even a successful
rehearsal with identical migration ledgers would prove runtime switching
only, not a real schema-changing upgrade. Review the observed releases
and migration changes before accepting coverage.

No VPS provisioning, real credentials, database downgrade, database
restore, production deployment or Beta GO is authorized.
