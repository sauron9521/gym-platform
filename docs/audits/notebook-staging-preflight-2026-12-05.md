# Notebook Staging activation preflight — 2026-12-05

**Disposition: BLOCKED for persistent installation or external ingress.**
Owner decision: retire notebook CI use; reserve the notebook for test
and Staging. Reuse the existing HST02–HST07b.6 contracts rather than
creating a parallel deployment mechanism. Reviewed main
`3f0930ed8b4962ea86cfb57619d244649a0a0db0` (#1392).
This is a read-only host and repository assessment, not an
authorization receipt or a production/Beta GO.

## Observed host

Linux Mint 22.3 (Ubuntu Noble compatible), x86_64, Intel Core i5-12450H
(12 logical CPUs), approximately 15 GiB RAM with 11 GiB available and
8 GiB swap. Linux system, home and server data are on separate
filesystems. Existing Dev PostgreSQL, Redis and Mailpit have loopback
listeners. No application or edge listener on reserved TCP ports
80, 443 or 3000–3004 was observed.

| Gate                                     | Observation                                                                                        | Disposition                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| /srv filesystem                          | Dedicated ext4; Docker and staging paths resolve on that mount                                     | Mount observation pass                         |
| /srv free space                          | 20,603,265,024 bytes (19.19 GiB)                                                                   | Fail: host guard requires 40 GiB               |
| Retired CI VM                            | Disabled, inactive; qcow2 allocated 58,143,473,664 bytes                                           | Owner-approved disposal pending                |
| Docker                                   | 29.10.1 installed, enabled and active                                                              | Privileged inventory blocked                   |
| Compose                                  | 5.8.1 installed                                                                                    | Installed, full render pending                 |
| Caddy                                    | 2.11.9 installed; default service masked/inactive                                                  | Candidate edge not installed or activated      |
| nftables                                 | 1.0.9 package installed; binary present                                                            | Enforcement and boot persistence unverified    |
| Cloudflared                              | Active/enabled; loopback readiness HTTP 200, four connections                                      | Connector only, not external Access acceptance |
| Staging directory                        | Existing private preparation and prior rootless trial                                              | Preserve; not accepted persistent deployment   |
| Trusted executable and input directories | /opt/ovranto/staging-home and /etc/ovranto/staging-home absent or inaccessible to current operator | Blocked                                        |
| Protected Docker inventory               | Operator not in Docker group; socket permission denied                                             | Require reviewed privileged operator execution |

The retired CI image is approximately 54.15 GiB allocated. If
explicitly approved for deletion, after checking that the exact
disk is unused and preserving required evidence, expected free space
is approximately 73.3 GiB. Re-measure after cleanup; do not prune
shared Docker, delete backups or modify unrelated partitions.
No disk or credential contents were copied or deleted by this audit.
No generic privilege escalation or Docker-group access is proposed.

## Release and lifecycle evidence

The notebook development checkout is at historical commit
`0601e6a75b6db8297935a3309e4c5947230f3681` (#1176).
Do not execute it as the current trusted installer. The previous
rootless trial directory, verified-release file and older release
directories remain present; their existence is not fresh signed
release evidence or authorization to reuse the trial network.

The latest successful full-stack release/publish runs visible during
review are [46718979943](https://github.com/sauron9521/ovranto/actions/runs/46718979943)
and [46721020090](https://github.com/sauron9521/ovranto/actions/runs/46721020090)
from 2026-12-01. The latest successful integrated rollback run observed
is [46729835171](https://github.com/sauron9521/ovranto/actions/runs/46729835171)
from the same date. Fresh exact-source release/publisher identity,
artifact availability, signed release-bound rollback evidence and
current installer compatibility were not verified. Do not infer
current canonical publication or deployment authorization from these
historical runs. At review the #1392 CI run was still in progress;
both exact-source workflows must pass for a new release candidate.

## Ordered next steps

| Slice  | Required action and acceptance                                                                                                                                               |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HST-A1 | Owner-approved disposal of retired CI disk, measure free space; privileged read-only host inventory must pass without touching Dev                                           |
| HST-A2 | Review and install root-controlled code and private inputs/credentials, test actual Docker/nftables isolation, loopback publications and boot policy before enabling restart |
| HST-A3 | Fresh signed adjacent release pair and independent encrypted off-host recovery drill (PostgreSQL, Redis, media); exact release-bound owner evidence                          |
| HST-A4 | Approved guarded first install: authenticated dependencies, explicit migration, API and mail probes, web probes, durable local acceptance                                    |
| HST-A5 | Private edge TLS, firewall persistence/reboot, direct-peer and Access denial; only then attach reviewed staging routes                                                       |
| HST-A6 | Synthetic real API Web and Mobile journeys, alert delivery and bounded k6 load from separate desktop; never use production data                                              |

The home-hosted design requires a private socket edge and authorized
connector, not direct app-port forwarding. Preserve existing Dev
services and the prior rootless trial. Use synthetic accounts only.
No automatic database downgrade, restore, deployment or public
origin is authorized. No host configuration, service state, DNS,
credentials, release publication or database was changed.

References: [home-hosted staging contracts](../../infra/docker/home-hosted-staging.md),
[local VM acceptance](../operations/local-ubuntu-vm-acceptance.md),
[staging readiness evidence](../operations/staging-readiness-inventory.md),
[CIO24 runner decision](ci-runner-runtime-acceptance-2026-12-05.md).
