# INF09b.1 — inactive staging digest-only Compose candidate

The staging deployment preparation reuses the existing production API
base and full-stack web overlay. A third overlay,
`compose.staging.candidate.yaml`, defines the distinct staging project
and six required image references. The deployment candidate is inactive;
it is not an operator deployment command or permission to start services.

## Contract

- All six application images use their component-specific registry
  reference from the independently verified full-stack release receipt.
  The candidate resets inherited builds and sets pull policy to never.
  Pulling and attesting the exact images is separate, future work.
- Application services have a staging-candidate profile; the migration
  image retains its ops profile and no restart policy. Profiles reduce
  accidental startup but are not a security or authorization boundary.
- API and four web services keep the existing loopback ports. Avatar
  storage and the default network are project-scoped. No external volumes,
  public ports or host mounts are introduced.
- Notification dispatch/email, retention and HTTP metrics are disabled.
  Trusted proxies remain empty and mail is restricted to the synthetic
  test recipient. This is not a live SMTP configuration.

The existing [private staging environment contract](../ansible/staging-secrets.md)
is reused unchanged. PostgreSQL, Redis and SMTPS are not provisioned by
this overlay. Authenticated dependency services and their persistent
storage, trust and secret files must be implemented and verified separately
before any application startup. Network names alone do not establish
isolation from the host or other environments.

## Offline verification

```sh
node scripts/staging-digest-fixture.mjs
```

The test generates synthetic private inputs outside the checkout, derives
the six package names using the existing release contract, assigns
deliberately nonexistent digests, and renders all three Compose files
with a clean subprocess environment and a random project name.
It checks exact image identity, no build, no automatic pull, service
profiles, secret scope, loopback ports and project-local volumes/network.
A missing image input, a mutable tag, a reintroduced build and a
non-loopback binding must be rejected. No rendered secrets are printed.
The test only calls Compose config. It does not contact a registry, Docker
daemon or staging host. Synthetic digests are not signature evidence.

## Remaining deployment preparation

- INF09b.2a: [authenticated PostgreSQL and Redis dependency candidate](staging-state/README.md),
  isolated runtime tests and persistence.
- INF09b.2b: [authenticated SMTPS dependency candidate](staging-mail/README.md),
  certificate trust and recipient refusal; integrate with the signed application stack later.
- INF09b.3a: [integrated staging model](staging-integration.md),
  health dependencies, scoped trust and explicit migration ordering contract.
- INF09b.3b: [reusable signed release verification](staging-release-verification.md),
  exact image pulls and independent provenance/SBOM verification.
- INF09b.3c: [manual signed integrated runner](staging-integrated-runner.md),
  explicit migration and startup checks.
- INF09b.3d: [signed integrated runtime PASS](https://github.com/sauron9521/gym-platform/actions/runs/46183171872), runner-only evidence.
- INF09b.4a: [deployment failure and rollback policy](staging-deployment-recovery.md),
  advisory fail-closed classification.
- INF09b.4b.1: [signed release pair and state-preserving model](staging-release-pair.md).
- INF09b.4b.2: [database/backup and data continuity probes](staging-data-continuity.md).
- INF09b.4b.3: [manual integrated runtime rollback runner](staging-integrated-rollback.md).
- INF09b.4c: actual signed acceptance requires a second approved publication.
- INF09c: local Ubuntu VM acceptance before separate VPS authorization.

No cloud resources, public ingress, live credentials, real migrations
or service activation are authorized. Production and Beta remain NO_GO.
