# INF09b.2a — authenticated staging PostgreSQL and Redis candidate

This standalone dependency model is for disposable runtime tests only.
It is not yet merged with the application deployment overlay. No actual
host, staging database or migration is authorized by this fixture.

## Dependency contracts

- PostgreSQL 17 and Redis 8 reuse the digest-pinned images from the existing
  recovery and full-stack rehearsals. No automatic image pull or build is
  part of the Compose model.
- PostgreSQL initializes a separate bootstrap superuser and the
  non-superuser database owner `ovranto_staging`. Both have independent
  synthetic passwords. Local and host authentication require SCRAM-SHA-256.
  The role may create schema objects in its own database, but cannot create
  roles/databases or bypass row-level security as a role attribute. Database
  and table ownership still grants substantial privileges. Separate runtime
  and migration roles remain a later access-policy decision.
- Redis requires an ACL password, with a SHA-256 password hash in a read-only
  file and dangerous commands denied. The default authenticated user can
  access all keys in this single fixture instance. Redis uses AOF everysec,
  rejects truncated AOF startup, and uses noeviction with 128 MiB maxmemory
  within a 256 MiB container limit. These are candidate resource settings,
  not measured capacity or a complete application-specific ACL.
- Both services have authenticated health checks, bounded resources,
  no published ports, a project-local internal network and private named
  data volumes. Redis runs nonroot, read-only except its data volume;
  PostgreSQL uses its official initialization entrypoint and drops to its
  package postgres user.

## Verification

Run from the repository root:

```sh
node scripts/staging-stateful-fixture.mjs
```

The fixture creates a random project, uses the existing synthetic staging
input generator, adds a distinct random bootstrap password and derives
the Redis ACL hash in a temporary 0700 directory. It passes a minimal
subprocess environment and explicit private env file. The rendered
Compose model is checked for exact images, service identities, network,
volumes, and allowed read-only bind mounts before startup. Only the
two pinned public dependency images may be pulled. No application image,
external database, live data or real credentials are involved.

Authenticated PostgreSQL queries verify database/role identity, restricted
role attributes, failed wrong-password login and forbidden role creation.
Redis denies unauthenticated and wrong-password commands and CONFIG SET;
authenticated writes are allowed. Both services are stopped and restarted
with their own named volumes; the test verifies the original PostgreSQL
row and Redis value/TTL. Cleanup removes only the randomly named fixture
project and its volumes and temporary files. Rendered credentials and
parser/command exceptions are not printed.

## Remaining boundaries

This is a graceful restart test, not a disk-loss or crash recovery test.
The separate INF06 fixtures cover additional PITR and AOF recovery cases.
Application connectivity, exact ioredis command compatibility, migration
permissions, TLS between hosts, credential rotation and bootstrap secret
removal need verification before real staging. Environment variables can
be inspected by a Docker administrator; the temporary ACL file is readable
inside its protected directory and is not a production secret store.
No production role, real database, SMTP server or migration is contacted.
INF09b.2b prepares the [authenticated SMTPS candidate](../staging-mail/README.md)
using the existing Mailpit rehearsal. The signed application integration and operator approval remain
separate. Production and Beta remain NO_GO.
