# NM10.2d.1 — API release and host digest identity

Reviewed main [e071e8bf](https://github.com/sauron9521/gym-platform/commit/e071e8bf8b466388730db1add1cdc7ea771bc23b), after [NM10.2c](nm10-full-stack-digest-recovery.md). #1155 merged; final-head [CI](https://github.com/sauron9521/gym-platform/actions/runs/46657336974), [Web / Integration E2E](https://github.com/sauron9521/gym-platform/actions/runs/46657336746) and [advisory static analysis](https://github.com/sauron9521/gym-platform/actions/runs/46657336758) passed.

This slice centralizes API-only digest and forward-pair identity. The canonical candidate path is pure validation, not signed verification or deployment authority. Repository rename and canonical activation remain **NO_GO**.

## Shared contract

The new api-digest-identity module uses the existing artifactIdentity mapping and requires exact runtime and migrate package names, an immutable lowercase SHA256 reference, two distinct component digests and explicit source/publisher SHA for full release identity. No mutable tag, mixed namespace, unexpected owner, component substitution or appended suffix. Both approved namespace families are representable.

Forward pair checks require distinct source SHA and four distinct digests across both releases, even across namespaces and components. Old→old, old→new and new→new are candidate transitions under the appropriate current repository context; reverse and premature canonical transitions fail closed. Current repository context here is a caller assertion, not authenticated GitHub metadata. Historical host readiness reports do not carry the previous publisher SHA; validate both previous immutable refs and source SHA without fabricating that missing value. Candidate host validation additionally requires a correctly scoped expected current runtime (or none), disallows reverse transition and rejects digest reuse.

## Integrated legacy-only boundaries

- API staging smoke and seven-phase upgrade/rollback request validators use the shared contract with legacy defaults. Existing confirmations, receipt fields and phase requirements remain.
- Production readiness evidence and operator approval use the shared identity checks, preserving existing GitHub run/repository ID, exact artifact, required CI jobs, receipt, private evidence and time-window gates. Canonical refs remain refused. No candidate report with claimed verified attestations is generated.
- Production digest guard and host preflight use the same legacy-only contract. Host receipt checks now require both complete previous digest refs, distinct sources and all four distinct digests instead of just a previous runtime prefix. Existing production Compose security assertions are unchanged.
- Production origin retrieval, signed workflow shell/attestation commands, project setup and actual publication/activation remain unchanged. No receipt schema, workflow, permissions, Compose YAML, app code, database or lockfile change. A later slice must address API-specific signed artifact-era evidence and original signer verification, plus project setup and external inventory. Explicit owner GO and actual adjacent signed release/rollback acceptance still required.

Targeted regression: 47/47 tests (nine added) covering both namespace shapes, all three candidate forward pairs, wrong package/registry/owner, duplicate digest, malformed refs, changed previous identity, missing publisher SHA, reverse/premature transitions, and rejection of canonical refs by executable staging/host/readiness boundaries. No real package pull or host deployment.

Fresh local acceptance: 632/632 root tooling tests across 87 files, documentation 3/3, workspace graph and ten client profiles passed. Actual Docker Compose config rendered both exact synthetic namespaces (2/2), validated existing hardened API/migrate model and confirmed that only the two image references differ. Canonical executable guard rejected the same candidate. No image pull or live activation.
