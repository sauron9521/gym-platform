# NM10.3a — Repository cutover evidence inventory

Reviewed main [137474f7](https://github.com/sauron9521/gym-platform/commit/137474f77b33178348e7b4ef8fee702412c9fbcb) on 2026-12-01, after [NM10.2e](nm10-project-identity.md). Track the remaining work under NR001, [#393](https://github.com/sauron9521/gym-platform/issues/393) and [#351](https://github.com/sauron9521/gym-platform/issues/351).

## Read-only GitHub observations

| Area                          | Observed evidence                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository                    | Public, unarchived, owner sauron9521, name gym-platform, numeric ID 1455816474, Node ID R_kgDOVsX_Gg, default branch main.                                                                                                                                                                                                                                          |
| Branch rules                  | [Public effective rules](https://api.github.com/repos/sauron9521/gym-platform/rules/branches/main) show ruleset 27157247, deletion and non-fast-forward protection, required PR with resolved threads and strict required status contexts. The contexts are Quality / Node 24, API e2e / PostgreSQL 17 and Web / Real API and PostgreSQL, all integration ID 15368. |
| Open PRs                      | [#1053](https://github.com/sauron9521/gym-platform/pull/1053) was open at the snapshot. Include it in continuity checks.                                                                                                                                                                                                                                            |
| Exact main workflows          | [CI](https://github.com/sauron9521/gym-platform/actions/runs/46671000133) and [Web / Integration E2E](https://github.com/sauron9521/gym-platform/actions/runs/46671000239) were in progress at the inventory snapshot. Recheck the exact reviewed head before cutover.                                                                                              |
| Public integration visibility | Releases, deployments and environments returned empty lists. Unauthenticated hooks, deploy keys, Actions permissions and classic branch protection returned HTTP 401. Pages returned HTTP 404. Authenticated confirmation is required for actual settings and integration coverage.                                                                                 |

## Legacy publication and rollback evidence

| Scope      | Observed evidence                                                                                                                                                                                                                                                                                                                                                                                                                                           | Remaining proof                                                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full stack | Successful legacy publication runs [46141639696](https://github.com/sauron9521/gym-platform/actions/runs/46141639696) and [46188810511](https://github.com/sauron9521/gym-platform/actions/runs/46188810511). Their digest receipt artifacts 15262376121 and 15280429706 were listed as unexpired, with expiration on 2026-12-28 UTC. [Integrated rollback run 46189610543](https://github.com/sauron9521/gym-platform/actions/runs/46189610543) succeeded. | See the NM10.3b readback below for current receipt and registry manifest verification. Preserve evidence before Actions retention expires and verify image pulls using the staging and rollback identities, including after rename. |
| API-only   | The public workflow run list for publish-ghcr.yml returned zero. The two newest visible staging-upgrade-rollback.yml runs failed.                                                                                                                                                                                                                                                                                                                           | Locate the approved API-only signed publication pair and a matching successful rehearsal, or record the evidence gap explicitly. Full-stack history covers its distinct artifact family.                                            |

The tracked archive workflows set seven-day Actions artifact retention. The tracked GHCR publication workflows set 30-day Actions receipt retention. Verify actual retention and package access independently. Artifact metadata and expiration timestamps describe Actions records. GHCR availability, receipt content and attestations require their own readback.

## NM10.3b — Full-stack signed receipt readback

Reviewed main [657093fc](https://github.com/sauron9521/gym-platform/commit/657093fc) on 2026-12-01. Retrieved both original Actions ZIP artifacts through authorized download. Each contained `receipt.json` and `manifest.json`. The source repository, release run, commit and ref matched between each receipt and its manifest. Both manifests matched the SHA-256 recorded in their respective receipts, and each pair contained the six expected component keys.

| Publication run                                                                    | Actions artifact | Receipt SHA-256                                                    | Manifest SHA-256                                                   |
| ---------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| [46141639696](https://github.com/sauron9521/gym-platform/actions/runs/46141639696) | 15262376121      | `5ab3640c512cd0b44af9b941521d655136665e4d5ade7e2b2299c3145bff9828` | `df09282fd94e07181b3328a9885d82d19bd0adfa38bc92136062d9a4a8a73918` |
| [46188810511](https://github.com/sauron9521/gym-platform/actions/runs/46188810511) | 15280429706      | `a915d521bd69f6947960995a5571a99e455aeee7e3a396af24ddd1e3c920f140` | `566c6b38901aa59299c49fa3e966d496f4df604a0536c45487d752534775a29e` |

For each receipt, the public GitHub attestation endpoint returned one bundle for its exact SHA-256. GitHub CLI verified each bundle against the downloaded receipt bytes with repository `sauron9521/gym-platform`, signer workflow `.github/workflows/publish-full-stack-ghcr.yml`, source ref `refs/heads/main` and the corresponding full publication commit as `--source-digest`. Both verifications returned one matching SLSA provenance result.

GHCR granted anonymous pull tokens for the six legacy package names. GET by the exact digest from each signed receipt returned HTTP 200 for all 12 component manifests. SHA-256 of each response body matched its signed digest reference. This readback covers registry manifests at the audit time. NM10.3c below records fresh OCI provenance and SPDX verification. Full image layer pulls using staging and rollback identities, durable receipt retention, and post-rename access remain open.

The successful legacy full-stack rollback run remains historical evidence. API-only publication and rollback, authenticated GitHub Project and integration settings, GHCR private access and linkage, and the owner's separate cutover approval remain open.

## NM10.3c — Full-stack OCI attestation readback

Reviewed main [4762bdec](https://github.com/sauron9521/gym-platform/commit/4762bdec) on 2026-12-01. Reused the exact OCI references from both signed receipts above. For each digest, fetched the GitHub attestation bundles from the repository's public attestation endpoint and verified the OCI reference with GitHub CLI. Each verification pinned the repository, exact publisher workflow `.github/workflows/publish-full-stack-ghcr.yml`, source ref `refs/heads/main`, and the full publication commit for that receipt.

| Publication run                                                                    | Publication commit                         | Components                                     | SLSA provenance v1 | SPDX Document v2.3 |
| ---------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------- | ------------------ | ------------------ |
| [46141639696](https://github.com/sauron9521/gym-platform/actions/runs/46141639696) | `7831bc6d264c8d951d2d7be50a2c3d9b78ffc7eb` | runtime, migrate, landing, web, trainer, admin | 6/6                | 6/6                |
| [46188810511](https://github.com/sauron9521/gym-platform/actions/runs/46188810511) | `d74e670fb0577592cec96fbd19e57872548a5db7` | runtime, migrate, landing, web, trainer, admin | 6/6                | 6/6                |

Each of the 24 predicate checks returned one matching attestation. Two provenance checks for the second release initially failed during Sigstore public verifier initialization under concurrent execution. Both passed on sequential retries with the same bundles and verification flags.

This establishes current signature and subject verification using GitHub-hosted bundles for the two legacy full-stack releases. Full layer pulls using staging and rollback identities, post-rename bundle and package access, durable receipt retention, and API-only evidence remain open.

## NM10.3d — Full anonymous GHCR blob readback

Reviewed main [d9f54ea8](https://github.com/sauron9521/gym-platform/commit/d9f54ea8) on 2026-12-01. Used the immutable image references in both verified receipts. Requested anonymous repository-scoped pull tokens, fetched the exact digest manifests, and selected the Linux/amd64 child when the signed digest identified an index. Verified SHA-256 of each manifest and verified the selected child descriptor's size when present.

Streamed each selected image's config and all compressed layers through SHA-256 and checked each byte count against its manifest descriptor. The counts include repeated blobs across images. Image files were discarded after verification.

| Publication run                                                                    | Linux/amd64 images verified | Config and layer blobs verified | Bytes streamed |
| ---------------------------------------------------------------------------------- | --------------------------- | ------------------------------- | -------------- |
| [46141639696](https://github.com/sauron9521/gym-platform/actions/runs/46141639696) | 6/6                         | 58                              | 765,624,530    |
| [46188810511](https://github.com/sauron9521/gym-platform/actions/runs/46188810511) | 6/6                         | 58                              | 765,629,122    |

This establishes current anonymous retrieval of the complete Linux/amd64 image content before the rename. Actual staging and rollback identity pulls, unpack/runtime acceptance, package linkage and ACLs, durable receipt retention, and post-rename access remain open.

## Evidence required for owner review

1. Capture sanitized current repository settings and the exact green main SHA. Record effective rules, bypass actors, Actions access, installed apps, hooks, deploy keys, Pages, environments and external consumers. Record credential references and owners without collecting credential values.
2. Read the live delivery Project with authorized access. Record its Node ID, repository link, Status field and option IDs, views and Issue item identities. Review pagination completeness and archived item visibility before comparing Project state.
3. Inventory the eight old and candidate package pairs from [NM10.1](nm10-repository-rename-readiness.md). Record existence, visibility, repository linkage, Actions access and staging/rollback pull permissions for each relevant package. Preserve original receipts and the rollback evidence in approved storage and verify both independently by immutable digest.
4. Confirm the publication freeze, operator ownership and post-rename checks for immutable repository and Project identity, protected main, PR history, required checks, GitHub Actions and the GitHub connector. Plan the separate legacy-to-canonical staging rehearsal with rollback to the previous signed digest.

**Disposition: NO_GO for repository rename and canonical publication.** The public inventory, historical full-stack rehearsal, signed receipt readback, OCI attestation verification and full anonymous blob retrieval are recorded. Authenticated integration and Project inventory, operator image pulls, package settings, API-only evidence and the separate owner GO remain open. NM10.4 and NM10.5 retain separate approvals.
