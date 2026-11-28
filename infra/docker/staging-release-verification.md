# INF09b.3b — reusable signed release verification

The existing manual signed full-stack rehearsal now exposes its
verification step as `verifySignedRelease(env)` from
`scripts/full-stack-signed-staging.mjs`. The existing workflow, explicit
confirmation, CI gate, release contracts and rehearsal entry point are
unchanged. No new manual workflow or automatic deployment trigger is added.

## Verification boundary

The function validates the exact source and publisher main run identities,
requires successful source main CI, downloads the named publisher artifact,
verifies the manifest and receipt signatures, validates their contents and
manifest hash, then verifies all twelve OCI provenance/SPDX attestations.
Only after all fourteen attestations succeed may it pull the six exact
linux/amd64 digests. Each pulled image must match its manifest identity,
registry digest, source labels, component, pilot profile and nonroot user.

The result contains source, manifest and receipt in memory. Temporary
download files are removed on success or failure. No service, database,
migration or Compose command is invoked by the verifier itself. A failure
throws and returns no verified result; already pulled images may remain
in the local cache. Never treat cached images or a saved JSON object as
independent signature evidence. The caller must verify again for a new
activation attempt and maintain exclusive control over the deployment
inputs and local Docker daemon.

The optional command adapter is for offline tests only. Real callers must
use the default gh/Docker adapter and the existing explicit rehearsal
authorization. This function is not an authorization token, host preflight,
a fresh vulnerability scan, or permission to deploy on a VPS.

## Offline regression tests

```sh
pnpm exec vitest run --config vitest.config.mts scripts/full-stack-signed-verification.test.mjs
```

The thirteen tests execute the real orchestration against a synthetic
command adapter, including temporary artifact files and actual manifest
hash validation. They check all fourteen attestation calls before any
pull, six digest pulls and identity inspections, authorization refusal,
failed builder/publisher/latest CI, missing artifact, failed manifest or
receipt signature, mismatched receipt hash, final SBOM failure, pull
failure, registry digest mismatch and image identity mismatch. Failure
before the pull gate must produce zero Docker calls. Temporary files are
cleaned up and the adapter rejects all commands outside the verifier.

These are offline tests, not new cryptographic or registry evidence.
The prior successful INF08 candidate remains the recorded real signed
rehearsal. Its receipt must still be available and reverified before any
integrated runtime attempt. The [manual integrated runner](staging-integrated-runner.md) reuses this
verifier before the disposable integrated model can start dependencies,
explicitly run migrations and start API/web services. Production and Beta remain NO_GO.
