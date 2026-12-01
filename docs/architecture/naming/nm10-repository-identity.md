# NM10.2a — Repository trust identity foundation

Reviewed main [10a598b5](https://github.com/sauron9521/gym-platform/commit/10a598b55f60c2f0625107974a3f4f804c27aa06), after [NM10.1](nm10-repository-rename-readiness.md). #1152 is merged; its exact-head [CI](https://github.com/sauron9521/gym-platform/actions/runs/46641401608) and [Web / Integration E2E](https://github.com/sauron9521/gym-platform/actions/runs/46641401543) succeeded.

This bounded implementation is the trust foundation, not the complete NM10.2 cross-era signed-release migration. Repository rename and new-name release execution remain **NO_GO**.

## Identity policy

The shared repository-identity module pins immutable GitHub repository ID 1455816474 and two exact case-sensitive names: sauron9521/gym-platform and sauron9521/ovranto. Verify expected name and numeric ID together in trusted REST metadata; GitHub Actions context uses the exact string representation of the ID. A name, redirect, arbitrary supplied repository or self-asserted receipt field is not a trust anchor. A public read-only GitHub Actions run GET for run 46641401608 confirmed actual REST shape: repository.id is numeric and repository.full_name is the current legacy name. No secret or private metadata read.

Artifact identity is independent of current metadata. A pure function maps each approved exact name to its API runtime, migrate and six full-stack package namespaces. It does not authorize publication, infer which era a historical run belongs to or authenticate any digest. Existing immutable tags, source labels, component IDs and receipt schemas are retained. No rewritten history or alias-based signature acceptance.

## Integrated consumers

| Boundary                                                | Change                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exact main CI gate                                      | Reject missing/incorrect repository ID in matching runs, including a newer same-name run with incorrect ID; preserve latest-run success requirement. Explicit legacy-only release gate prevents new-name execution until cross-era implementation and separate owner GO.                                      |
| Full-stack release builder and publisher run validation | Require exact approved name and numeric ID. Target generation uses the shared artifact namespace. Existing signed staging request remains legacy-only.                                                                                                                                                        |
| API GHCR promotion                                      | Restrict repository input to the two approved names; validate exact REST ID/name; pure publication target generation uses shared artifact namespace. Existing publication workflows still run the legacy-only CI gate before builds/pushes.                                                                   |
| Production readiness and release-origin                 | Require trusted numeric ID and legacy name in publisher, staging and CI metadata. Preserve existing report shape, signer-workflow and digest checks, operator gates and NO_GO; no canonical production acceptance.                                                                                            |
| Roadmap milestone sync                                  | Validate Actions repository context and fresh GET repository metadata before listing issues/milestones or writes. Reject redirects, unknown names and IDs; preserve main, manual confirmation and current mutation policy. Both exact names can be used only when metadata matches. No actual sync performed. |

The workflow source, existing release and production-host shell validators, migration source inventory, deployment recovery policy, project setup, staging pair and integrated runner are unchanged. No API/database/client changes. This PR introduces no permission expansion or new workflow dispatch. No external operations are necessary to merge it.

## Regression and remaining work

Tests cover both exact names and eight package namespaces per era; missing/wrong ID, string instead of numeric REST ID, wrong owner/case/suffix, old/new metadata mismatch, negative publisher/builder validation, newer same-name untrusted CI metadata, explicit new-name release NO_GO, production evidence wrong/missing ID, and milestone preview/apply preflight including redirect failure and no writes on wrong identity. Current receipt, workflow and release gate tests remain in place.

Next NM10.2b: separate verified current repository metadata from original artifact-era identity in signed full-stack verification and staging/rollback pair selection; bind artifact era to validated signed receipt, source SHA/run and signer, not current full_name. Adapt production API readiness/host shell paths and project automation in subsequent bounded slices. Do not remove the legacy execution gate merely because both names are recognized. Real old/new attestation retrieval, package ACLs, exact approved signer, cross-era rollback rehearsal and owner approval are still required. No canonical release publication, production deployment, remote rewrite, repository rename or GitHub settings change authorized.

Verification: 581/581 root tooling tests across 85 files (seven additional tests), documentation 3/3, exact targeted regression suite and staged diff checks passed. No actual milestone changes or signed release workflow invocation; real cross-era attestations remain unverified.
