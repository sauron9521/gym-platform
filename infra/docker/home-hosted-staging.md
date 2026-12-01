# Home-hosted staging architecture candidate

**Status:** proposed for owner review, 2026-12-01. This is a bounded
preparation slice, not a deployment runbook, an acceptance result or
permission to publish services. Refs #351 and #393. Preserve
[INF01](../../docs/operations/infrastructure-hosting-decision.md), the
[staging edge](../proxy/staging-edge.md) and
[deployment recovery](staging-deployment-recovery.md) gates.

## Target and observed host

Home-hosted staging is a temporary, isolated test environment on an
owner-controlled laptop. It is not production, a Beta launch, an HA
environment or a substitute for the clean Ubuntu VM acceptance. The
approved Hetzner Germany production decision and EUR 50 ceiling remain
unchanged. No provider procurement is included.

Read-only operator inspection on 2026-12-01 found Linux Mint 22.3
(Ubuntu-compatible, not the approved clean Ubuntu 24.04 VM), AMD64,
Intel i5-12450H with 12 logical CPUs, 15 GiB RAM with approximately
12 GiB available, and approximately 80 GiB free on the dedicated
98 GiB ext4 /srv mount. These are observations, not resource guarantees.
Docker and Compose are installed; the Docker service is enabled.
Existing development PostgreSQL, Redis and Mailpit use loopback ports.
The staging directory is private, Cloudflared is connected as a system
service, and Caddy 2.11.9 is installed with its default unit masked.
No staging application, edge listener or DNS route was verified active.
Host security, updates, storage durability and load still require review.

## Isolation and persistent lifecycle

Use the following proposed boundaries; the later implementation must
validate them against the effective configuration before any daemon
operation.

| Boundary         | Candidate                                                                              |
| ---------------- | -------------------------------------------------------------------------------------- |
| Host layout      | Dedicated /srv/ovranto/staging; separate from dev                                      |
| Compose identity | Fixed project ovranto-staging-home, explicit on every operation                        |
| Release files    | Immutable SHA-specific checkout and verified image receipt                             |
| Private inputs   | Separate environment and secret files, 0700 parent and 0600 files where possible       |
| Data             | Project-owned PostgreSQL, Redis and avatar volumes; no external dev/production volumes |
| Network          | Project-owned private dependency network, no host network or Docker socket mounts      |
| Host listeners   | Only five application loopback bindings; no dependency listeners                       |
| Migration        | Explicit one-shot operation; no implicit migrate or seed on startup/reboot             |
| Restart          | Long-lived services restart under reviewed policy; migration never restarts            |
| Logs             | Bounded local logs; no credential or token output                                      |

Reuse the existing [digest candidate](staging-deployment-candidate.md),
[authenticated integration](staging-integration.md) and
[private input contract](../ansible/staging-secrets.md) rather than
forking application images or copying private development settings.
A distinct persistent overlay and validator must preserve pinned
dependency images, resource limits, health checks, private mounts and
notification/metrics restrictions. The disposable integrated runner
must not be repurposed: its random projects and volume deletion are
incompatible with persistent state.

Reserve the currently documented staging loopback ports 3000–3004.
Development application processes can also use these ports; preflight
must fail on conflicts rather than stopping or replacing dev. A later
review may choose a disjoint port mapping and update the staging
environment validator and edge together. Do not bind to all interfaces.

Use a root-controlled deployment entry point, reviewed service identity
and explicit operator authorization, not a generic remote shell or
unrestricted Docker group membership. Docker access is root-equivalent.
The owner-accessible staging directory is a preparation location, not
a trusted privileged execution boundary. Before activation, provision a
root-owned, non-user-writable configuration and executable tree, with
least-privilege secret access and verified parent paths. Do not source
dotenv as shell code. Never store tunnel tokens, deployment credentials
or private values in Git, workflow logs or release receipts.

## External access candidate

Use the existing five staging hostnames and Caddy upstream mapping.
The intended request path is browser or authorized native client,
Cloudflare HTTPS and Access, outbound Cloudflared tunnel, loopback
Caddy edge, then the corresponding loopback application listener.
There is no router port forwarding and no direct public origin port.

The current local-CA Caddyfile is not a live tunnel configuration.
Review a dedicated tunnel-compatible edge, origin TLS verification
(including CA trust and hostname/SNI where HTTPS is used), strict host
allowlist, sanitized forwarding headers and internal route denial.
Do not use no-TLS-verify or bypass Caddy by routing directly to app
ports. Confirm local-only binding and direct-peer trust before exposure;
a loopback source alone does not identify an authorized tunnel caller.

Configure deny-by-default Cloudflare Access for all five staging hosts
before attaching routes. Allow only explicitly approved test identities;
admin access must additionally retain application authorization and
step-up controls. Native clients require a separately reviewed access
flow; never bundle Cloudflare service tokens in Expo or browser code.
Do not weaken the API or make it public as a workaround. Verify
unauthorized denial, origin bypass resistance, cookie/CORS/CSRF behavior
and exact API issuer. Keep production DNS untouched. Tunnel connectivity
alone is not evidence of an authorized or working external application.

## Implementation sequence and acceptance

| Slice | Scope and required evidence                                                                                                                                            |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HST01 | This design; owner review, no live changes                                                                                                                             |
| HST02 | Persistent Compose candidate, render-only positive/negative checks; reject mutable images, external volumes, port conflicts and unsafe overrides                       |
| HST03 | Private inputs and state layout; independent keys, authenticated dependencies, reviewed ownership and persistent paths; synthetic fixture only until activation review |
| HST04 | Signed release loader and explicit migration ordering; verify current exact-commit CI, attestations, digests and rollback evidence; no deployment on failure           |
| HST05 | Local host lifecycle; runtime-only restart, reboot, data continuity, backup and actual restore, no implicit migrations; preserve dev                                   |
| HST06 | Tunnel edge/Access review; trusted origin connection, denied unknown hosts and internal paths, fail-closed authorization before DNS changes                            |
| HST07 | External acceptance; authenticated web/native journeys, TLS and proxy evidence, monitoring alert delivery and bounded load test                                        |

HST02–HST03 and design/test work for HST06 can proceed while the
independent signed rollback work is being corrected. HST04 activation
requires the existing release and rollback gates to pass; do not weaken
them. HST05 precedes attaching external routes. Host or edge changes
require explicit review and an operator-controlled activation step.

Capture actual release SHA, immutable image identities, project/volume
identity, host resource headroom, observed health, restart and restore
results, and access-denial evidence without secret values. Keep state on
the dedicated filesystem, monitor free space and reserve room for two
verified releases and restores. Test power loss, Wi-Fi outage, lid and
battery behavior without claiming availability guarantees. Independent
off-host backups and monitoring remain required; local copies on the
same SSD are not sufficient. Use synthetic accounts only. No automatic
deployments, production or Beta GO, or cloud provisioning in this slice.

## HST02 — persistent Compose render candidate

The new [home overlay](compose.staging.home.yaml) is layered after the
six existing staging integration files. It restores only the five fixed
loopback application ports, keeps private dependency networking and
project-scoped volumes, opts long-lived services into an explicit
home-candidate profile, and adds bounded logs and restart policy.
Migration remains a separate one-shot ops service. No seed is added.

From the repository root with Node 24 and the pinned Compose version:

```sh
node scripts/staging-home-fixture.mjs
```

The CI fixture renders synthetic inputs and compares the complete model
with the integrated baseline, allowing only the documented lifecycle
and port changes. It rejects missing image inputs, mutable image refs,
duplicate/public ports, exposed dependencies, external or dev volumes,
network drift, implicit migration, unsafe proxy trust, builds and
restart drift. It never contacts the daemon or registry, never publishes
ports and never uses real secrets. Port collision checks here are
model-level; actual host port availability, internal-network loopback
reachability, reboot ordering, durable secret mounts, signed inputs,
backup/restore and first deployment remain unverified host gates.
Do not execute the candidate with Compose up. No deployment is authorized.
