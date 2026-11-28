# INF09b.4b.2 — disposable data continuity and backup probes

This slice adds reusable state probes for the next signed two-release
runner. It exercises real PostgreSQL, Redis and a synthetic media file
in the validated disposable integration model, not application images.
The existing recovery rehearsals and production backup policies remain
unchanged.

## State and schema observations

The probe checks the rendered model again before use, then identifies
the randomly named project's dependency containers and named volumes
through Compose labels. It reads PostgreSQL using the restricted
authenticated staging database owner and Redis using its authenticated
client. A synthetic marker row in a dedicated fixture table, a Redis
key with a one-hour TTL and a synthetic file in the avatars volume
must retain their values. The same dependency container IDs and volume
names must remain present. The TTL may decrease but cannot reset or expire.

The fingerprint binds the PostgreSQL schema-only dump (excluding owner
and ACL statements) and the ordered Prisma migration names, checksums
and completion state. Only the random pg_dump restriction wrapper
lines are normalized. Previously successful ledger entries must remain
unchanged; unfinished, rolled-back and duplicate migration entries
fail closed. A forward migration may add entries. After successful
migration, the runner must compare the fingerprint again across runtime
switches. This is a fixture-local observation using the same PostgreSQL
version, not a cross-version canonical schema format or a complete
integrity/security proof.

## Backup gate

Create a private custom-format PostgreSQL dump inside the disposable
database container with a restrictive umask. Bind it to a SHA-256 digest
retained in memory and validate that pg_restore can list both the marker
table data and migration ledger. Recheck the same archive after schema
expansion. Appending a byte must cause rejection even if the archive
remains readable. This is checksum and table-of-contents verification,
not a restore test or off-host backup. Existing INF06 restore/PITR
fixtures remain required. No automatic restore or reverse migration
is introduced. The fixture dump is removed when the random project
is destroyed; it is not uploaded.

## Real dependency fixture

```sh
node scripts/staging-data-continuity-fixture.mjs
pnpm exec vitest run --config vitest.config.mts scripts/staging-data-continuity.test.mjs
```

The fixture starts only the three pinned authenticated dependencies,
creates the unused avatars volume explicitly with the random project
labels, and uses a restricted no-network helper from the pinned
PostgreSQL image to write/read the synthetic file. The helper runs as
the image default user (root) with all capabilities dropped, a read-only
root filesystem and bounded resources. It never mounts host data.
The fixture creates a synthetic Prisma ledger and executes a synthetic
additive SQL schema change, not real application Prisma migrations.
It checks repeated stable fingerprints, changed schema fingerprint,
forward ledger, retained state, verified archive, tamper refusal and
unfinished migration refusal. Only its own random project is removed.
No application image is pulled or started; no actual user data exists.

The next runner must use real signed migration images and the actual
application's migration ledger, application-level authenticated
read/write checks and media adapter. It must independently establish
current evidence and owner approval rather than treating these marker
checks or a backup checksum as sufficient rollback authorization.
Actual signed two-release acceptance, full restore verification, live
RPO/RTO, real staging and Beta/production GO remain separate.
