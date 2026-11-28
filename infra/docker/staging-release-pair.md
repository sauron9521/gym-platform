# INF09b.4b.1 — signed release pair and state-preserving model

Preparation for a disposable two-release upgrade and runtime-only rollback
rehearsal. The existing single-release runner and API-only rollback workflow
retain their existing entry points. No new deployment or rollback workflow
is enabled.

## Release pair verification

The reusable `verifyReleasePair` helper accepts explicit rehearsal
confirmation and two sets of source SHA, builder run ID, publisher SHA and
publisher run ID. It reuses the existing signed full-stack verifier for
both releases. Before verification, the exact previous and target source
commits must be different, the four run identities distinct, and the
GitHub comparison must establish that the previous commit is an ancestor
of the target. Each release independently passes the existing main CI,
signed artifact, OCI attestation, exact digest pull and image identity
checks. A result is returned only after both releases pass and all six
component image references differ between them.

The pair helper has no CLI or deployment entry point. The future disposable
hosted runner must enforce its own workflow identity, authorization and
exclusive Docker context before calling it. Verification can populate the
local image cache but cannot start services or execute migrations. The
returned identities are not a deployment approval or independent evidence
of database compatibility.

## Same-project model

The shared integration model now supports rendering an alternate release
in the same private fixture directory and randomly named project.
The alternate model passes the same individual validation as the initial
model. Normalizing the six application/migration image references back to
the initial values must make the complete resolved models equal.
PostgreSQL, Redis, Mailpit, network, volumes, credentials, resource limits,
health conditions and mount paths remain unchanged. The original model is
not mutated.

This proves configuration equality, not actual state retention. The next
runner must explicitly migrate the target once and switch only the five
runtime services, without recreating dependencies or removing volumes.
The previous migration image must not run during rollback. The existing
recovery policy still requires actual compatibility evidence and owner
approval; a matching model alone does not establish eligibility.

## Verification

Run the existing integration fixture and targeted tests:

```sh
node scripts/staging-integration-fixture.mjs
pnpm exec vitest run --config vitest.config.mts scripts/staging-release-pair.test.mjs
```

The real Compose render uses synthetic digest references and validates
both models. Four additional mutations (JWT secret, database image,
database volume and network drift) must be rejected. The existing eight
negative model cases remain in place. The seven pair tests use synthetic
GitHub comparison and verification adapters to exercise exact inputs,
lineage, failure ordering, mismatched identity and digest substitution.
No actual signature verification, image pulling or runtime switch occurs
in these tests.

Only one successful full-stack publication was present at review on
2026-11-28. Actual signed two-release acceptance requires a second
approved publication, real synthetic read/write and media continuity
checks, database migration ledger/fingerprint, backup evidence, runtime
switch and explicit rollback without schema downgrade. Production and
Beta remain NO_GO.
