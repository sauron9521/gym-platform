# Notebook staging recovery — 2026-12-05

Status: synthetic independent-host restore PASS; owner review pending.
This audit records observed results, not an install approval or a
root-owned recovery review. No production data or live staging was used.

## Exact release binding

| Identity                 | Value                                    |
| ------------------------ | ---------------------------------------- |
| Repository / stable ID   | sauron9521/ovranto / 1455816474          |
| Previous source          | 8a1d9e6b15ba77746b4c44b7d4416dff93063a07 |
| Previous build / publish | 46718979943 / 46721020090                |
| Target source            | 17ebc0248d1a1a5fb3c232e0beefa5693e5908e1 |
| Target build / publish   | 47536844985 / 47537621235                |
| Rollback run / attempt   | 47539951525 / 1                          |
| Rollback workflow        | 29e9527012bad562f251c062eca65ae4c9161f50 |

The hosted rehearsal completed both jobs successfully. It verified both
signed releases and all OCI identities, applied forward migration,
preserved the previous application's compatibility, wrote and read
synthetic data in the target runtime, rolled the runtime back without a
database downgrade, and cleaned its disposable project. The signed
rollback evidence collector independently verified the exact pair,
repository, workflow, run and attempt on December 5. The signed
artifact expires on January 4, 2027 at 16:10:06 UTC.

## Actual independent-host restore

Source: notebook `sauron-notebook`. Recovery: physical desktop
`sauron-MS`. The first attempt rejected an absent local image ID;
the corrected source used exact registry digests and pulled only
missing dependencies. The source created fresh isolated PostgreSQL
and Redis containers, an acknowledged Redis multipart AOF, a
logical PostgreSQL dump and a synthetic media file with a database
hash reference. The source removed its temporary containers and
plaintext work directory. The archive was encrypted to the desktop's
disposable GnuPG recipient with AES-256; only the public key was on
the notebook. The ciphertext was copied via the authorized remote
operator connection, not a persistent backup transport.

| Observation                 | Actual                   |
| --------------------------- | ------------------------ |
| Recovery point UTC          | 2026-12-05T16:28:09.000Z |
| Restore started UTC         | 2026-12-05T16:36:46.000Z |
| Data restored UTC           | 2026-12-05T16:36:50.000Z |
| Recovery point age at start | 517 seconds (8m 37s)     |
| Restore interval            | 4 seconds                |
| Ciphertext size             | 2224 bytes               |
| Source / restore cleanup    | Both exit 0              |

The restore rejected a tampered ciphertext, checked the four payload
hashes and safe archive members, restored the logical dump into a
fresh empty database, verified the exact marker and media hash,
and restored the full Redis AOF, counter, unchanged absolute expiry
and absence of the expired key. Both targets had no network, host
bind mounts or published ports. The desktop's post-test Docker
inventory showed no containers with the probe label.

Original evidence remains on the operator machines. SHA-256 hashes
were independently re-read after the drill; no private key, raw
backup, secret, or plaintext dataset is committed here.

- Source log: `123c99ebfc774a9a43b8d8766524a62df5bc34e8c771452f2ffe60dc825f29fa`.
- Restore log: `7866939a8de219385824bc679ae8827cd58fb6ba683f2967c9ca6faf65cf9484`.
- Ciphertext (both hosts): `c5964e85fd7e3c64e2ca5a01e7e9e1a0041477a8813db47ba5d26906b4240908`.

## Limits and remaining authorization

The 517-second recovery-point age and four-second restore interval
meet the synthetic time thresholds only. They are not measured
production RPO/RTO, automated scheduling, full application restore,
PITR, key escrow, privacy reconciliation or off-site resilience.
The machines share a local network and potentially power. The
disposable private key is passphrase-free and expires after one day;
its root-equivalent operator custody is not a production key policy.
The archive must not be used for actual data or retained as a
production backup mechanism.

Before first install, the owner must independently review the
original reports, confirm that this synthetic scope suffices for
initial empty staging only, and explicitly authorize the exact
release. The root-owned recovery review must bind the exact release
request and report hashes, and remain within the seven-day gate.
No automatic review record, installation approval, token, or live
service was created by recording this audit. Separate real
application recovery, retention and geographically independent
backup remain mandatory before Beta/production admission.
