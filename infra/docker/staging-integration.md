# INF09b.3a — integrated disposable staging model

This slice joins the existing six application/migration images and three
dependency services into one render-only candidate. It is not a live
staging Compose deployment. All source files remain separate so their
standalone regressions and the existing signed full-stack workflow are
unchanged.

## Model

Merge the existing files in the following order, using an explicit
random project name and synthetic input directory:

1. `compose.prod.yaml`
2. `compose.full-stack.yaml`
3. `compose.staging.candidate.yaml`
4. `compose.staging.stateful.yaml`
5. `compose.staging.mail.yaml`
6. `compose.staging.integration.yaml`

The integration overlay removes all five loopback publications for this
disposable rehearsal, not for the future real staging host. All nine
services join the same internal project network. Avatars, PostgreSQL and
Redis retain separate project-local volumes; no external volumes or
builds are allowed. All services require preloaded exact image references
and use no automatic restart. The API receives only the SMTP public
certificate as an additional read-only bind, never the SMTP private key
or authentication file. The existing private synthetic environment
contract supplies the credentials; application notifications, retention
and metrics remain disabled.

## Planned startup sequence

1. Verify the exact approved release candidate, main CI, manifest,
   receipt and all OCI provenance/SPDX attestations. Pull and inspect
   exact digests only after successful verification.
2. Validate the complete Compose model, isolation and private input
   identity. Start only PostgreSQL, Redis and Mailpit, then require
   healthy authenticated database/cache checks and mail readiness.
3. Run the reviewed one-shot migration explicitly after PostgreSQL is
   healthy; stop if it fails. Do not auto-seed.
4. Start API only after successful migration and healthy dependencies.
   Check the application readiness endpoint and authenticated dependency
   compatibility, including the actual NestJS SMTP transport.
5. Start the four web services and validate the expected application
   journeys. An isolated edge probe and later private VM access are
   separate from this render-only slice.

The model expresses health dependencies, not a migration-success gate.
The runner must enforce explicit migration success before API startup.
Never issue a blanket Compose up with all profiles, which could run
migrations at the wrong time. Profile names are not authorization controls.
The [manual integrated runner](staging-integrated-runner.md) implements
this sequence; its first actual signed runtime acceptance is pending.

## Verification

```sh
node scripts/staging-integration-fixture.mjs
```

The fixture generates disposable synthetic credentials, a hashed Redis
ACL, a one-day mail certificate and a test password file outside the
checkout. It uses the existing helpers and synthetic digest references,
renders the application, stateful and mail models separately, and
compares them with the integrated result. It reuses the digest model
validator and checks the intended integration-only changes. It checks
dependency health conditions, all nine service identities, absence of
published ports/builds, no auto restart, internal networking, exact
project volumes, CA trust binding and API/migration secret scope.

Eight altered model cases must be rejected: automatic migration dependency,
missing Redis dependency, incorrect CA location, frontend secret exposure,
published PostgreSQL port, non-internal network, external database volume,
and a reintroduced migration build. The generated files are removed on
completion; private configuration and exception details are not printed.

The fixture only invokes Docker Compose config; it does not pull images,
start containers or contact the Docker daemon. Synthetic image references
are not release or attestation evidence. Independent dependency runtime
tests from INF09b.2a/b remain necessary. Actual integrated runtime,
migration success, Redis client ACL compatibility, application SMTP
authentication, rollback, and Ubuntu VM acceptance remain pending.
No provisioning, real secrets or deployment is authorized. Production
and Beta remain NO_GO.
