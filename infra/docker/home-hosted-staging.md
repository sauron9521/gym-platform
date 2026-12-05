# Home-hosted staging architecture candidate

**Status:** proposed for owner review, 2026-12-01. This is a bounded
preparation slice, not a deployment runbook, an acceptance result or
permission to publish services. Refs #351 and #393. The HST-A2.1 section
below supersedes the earlier network and restart candidates. Preserve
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

## HST03 — private input candidate

The offline input tool reuses the synthetic staging environment contract
and generates a single exclusive, caller-owned bundle under an existing
canonical private (0700) parent. It never replaces an existing bundle,
starts services or reads development credentials. Keep this candidate
outside Git. No operator credential or real user data is needed.

| File           | Mode | Purpose                                                                  |
| -------------- | ---- | ------------------------------------------------------------------------ |
| .env.staging   | 0600 | Independent database, Redis, JWT and SMTPS inputs; fixed staging origins |
| .env.bootstrap | 0600 | Independent PostgreSQL initialization credential                         |
| users.acl      | 0444 | Redis ACL with SHA-256 password hash, not plaintext                      |
| smtp.auth      | 0444 | Mailpit-only synthetic account                                           |
| smtp.crt       | 0444 | Private Mailpit trust certificate                                        |
| smtp.key       | 0444 | Mailpit private key                                                      |

The individually mounted read-only files must be readable by the
nonroot container users. The 0444 modes rely on a private parent on the
host; they are not acceptable outside that boundary. Host activation
must verify ownership, parent traversal permissions, container
identity and read-only mount scope. A Docker administrator remains
privileged. The intended active path is a separate root-controlled
configuration tree, not the user-writable staging preparation checkout.
Do not run a user-writable script as root.

To test the candidate from the repository root:

```sh
pnpm test:tooling scripts/staging-home-inputs.test.mjs
```

The tests use only temporary directories. The candidate CLI supports
init-candidate and check-candidate with an absolute new/existing bundle
path respectively; it prints fixed redacted messages. The check validates
literal env syntax, distinct credentials, exact ACL/auth correspondence,
private modes and ownership, certificate/key match, Mailpit SAN and
at least 14 days of certificate validity. The candidate certificate is
valid for 90 days, requiring a later reviewed renewal procedure.
An existing bundle is never regenerated as a repair or rotation step.

Actual staging credential provisioning, root-owned installation,
encrypted off-host recovery, certificate renewal, rotation, Docker
volume/data-root filesystem verification and runtime access tests remain
host gates. The signed loader must consume the exact validated bundle
without shell sourcing, keep credentials out of logs and explicitly
verify that the fixed project and its named volumes are staging-only.
No real secrets, service activation or deployment authorization here.

Before activation, record the actual Docker data-root and mount identity
with privileged read-only inspection. The proposed location is the dedicated
/srv ext4 filesystem; do not migrate an existing Docker data-root or move
Dev volumes as part of staging. Require the three fixed staging volume
identities and sufficient headroom for data, backups and two releases.
Mailpit capture is test-only and is not durable application state.

## HST04 — signed release preparation candidate

The [home release planner](../../scripts/staging-home-release.mjs)
binds the fixed home project to an explicit preparation request, previous
and target artifact identities, and an exact rollback workflow run
and attempt. The target must use the canonical OVRANTO artifact namespace.
It reuses the existing [signed verifier](staging-release-verification.md)
and [release pair](staging-release-pair.md) contracts, including forward
lineage, CI, signed manifests/receipts, OCI attestations and digest checks.

A successful rollback workflow alone is insufficient: GitHub run metadata
does not bind the dispatch inputs to the proposed pair. An independently
reviewed collector must establish the exact previous and target source,
builder and publisher identities for that run attempt. The candidate
requires a collector adapter; there is no default collector, live CLI,
automatic release trigger or host executor. Synthetic tests cannot
establish real rollback evidence, and arbitrary operator assertions
or copied JSON are not acceptable substitutes.

Preparation returns an ordered inactive plan only. It explicitly denies
deployment authorization, automatic rollback and restore. Host activation
requires root-controlled execution, validated private inputs and the
effective Compose model, project identity, backup and recovery evidence,
and separate explicit approval. Pull pinned dependencies, start only
dependencies, run one explicit forward migration, check API and SMTPS,
then start and probe web services. Never seed, downgrade the DB, remove
volumes or automatically continue after failure. Use the existing
[recovery policy](staging-deployment-recovery.md).

Run the offline tests from the repository root:

```sh
pnpm test:tooling scripts/staging-home-release.test.mjs
```

Tests cover refusal before external calls, rollback run identity and
exact binding, lineage and verification ordering, failures and immutable
image identity. They do not pull images or start containers. The current
successful disposable rollback run is historical evidence only; its
specific pair and current artifact availability must be independently
verified before a home deployment. A real collector, trusted command
environment, actual port and state preflight, backup/restore and host
activation remain separate work. No DNS, deployment or production GO.

## HST05a — first-install host inventory and lifecycle boundary

The [read-only host inventory](../../scripts/staging-home-host.mjs)
queries the local Unix Docker socket explicitly, without inherited
Docker context or Compose settings. It checks Docker activation,
the exact /srv/docker data-root, canonical paths, the dedicated ext4
mount for data and staging, and at least 40 GiB of available space.
The 40 GiB floor is a conservative candidate for this laptop, not a
capacity guarantee; assess realistic image and restore sizes separately.

The first-install check refuses any listener on ports 80, 443 or
3000–3004, including wildcard and IPv6 listeners. It rejects existing
container, volume or network names with the home project prefix and
resources bearing its Compose project label, even under another name.
Existing Dev resources are not touched. A preexisting home project
requires a separate identity/recovery review, not deletion or reuse.
No socket permission changes, image pulls, daemon updates, migrations,
service starts/stops or filesystem mutations occur.

Run the offline tests:

```sh
pnpm test:tooling scripts/staging-home-host.test.mjs
```

The read-only CLI is `node scripts/staging-home-host.mjs first-install`.
If Docker administrator privileges are required, use only an installed,
reviewed root-controlled tree and trusted Node binary; never elevate a
user-writable checkout. The CLI emits a fixed result and no resource
names, secret values or exception output. A failed Docker query is a
failure, not proof that the project is absent. The inventory is a
point-in-time observation; repeat under the deployment lock before
activation. It cannot prove trusted input ownership, backup sufficiency
or availability of UDP routes.

### Persistent lifecycle and recovery

- First activation remains separately authorized, using the signed
  release plan and explicit dependency/migration/API/web ordering.
- For ordinary restart of an already accepted release, use the exact
  existing project and container identities. Start only existing
  long-lived containers; do not use blanket Compose up, recreate,
  build, pull, migration, seed or volume deletion as a reboot action.
- For controlled maintenance, stop ingress before stopping web/API
  and then dependencies if required. Preserve all three durable volumes.
  Resume in dependency/API/web order and recheck readiness before ingress.
- The HST02 restart policy can restart already created containers when
  Docker returns. It does not prove ordering, readiness or an authorized
  release. A reviewed systemd readiness/edge guard and tested boot
  behavior are still needed; do not enable a migration-bearing unit.
- Reuse the existing [backup/recovery candidates](../recovery/README.md):
  encrypted off-host DB/WAL and media, Redis security-state recovery,
  separately managed keys, isolated restore and measured RPO/RTO.
  Local copies on the same disk and a synthetic restore are insufficient.

No systemd unit is installed by this slice. HST05b must bind the actual
verified persistent deployment, trusted configuration and backup
evidence before installing any restart/maintenance orchestration.
No real host acceptance or deployment authorization is implied.

## HST05b — accepted runtime lifecycle candidate

The [existing-container lifecycle](../../scripts/staging-home-lifecycle.mjs)
provides explicit maintenance and resume orchestration for an already
accepted canonical-era release. It is not a first-install deployer.
It checks exact container IDs, image IDs and immutable refs, Compose
configuration hashes, project/service labels, three volume identities,
and the private network identity against trusted acceptance evidence.
The accepted record must be collected independently during activation,
not reconstructed from the current state after drift.

A trusted caller must supply the exclusive host lock, independent
acceptance and recovery verification, projected Docker inspection,
ingress closure, restricted Docker execution, bounded health waits and
runtime probes. There is no default live adapter, CLI or systemd unit.
The Docker command builder accepts only container start/stop by full
immutable container ID on the local Unix socket. No Compose up/down,
migration, build, image pull, container recreation, seed, volume
deletion, automatic rollback or restore is part of this lifecycle.

Both maintenance and resume close ingress before runtime changes.
Maintenance stops web services, then API, then dependencies. Resume
starts dependencies, API and web services in order, requiring healthy
state at each step, then probes application readiness. Already-running
healthy containers are not restarted; already-stopped containers are
not stopped again. The project identity is rechecked before and after
every container operation. Any exception aborts further operations
without automatic rollback or restore. Ingress stays closed; HST06
must independently approve opening it again. A partial transition is
not repaired by blindly rerunning or replacing containers.

Run the offline tests:

```sh
pnpm test:tooling scripts/staging-home-lifecycle.test.mjs
```

The tests use synthetic accepted/observed metadata and fake command
adapters. They do not prove actual Docker or systemd behavior. The
trusted host adapter must inspect the complete effective configuration,
mounts, published bindings, volume labels and attachment identity,
and verify accepted state from root-controlled storage. The projected
contract cannot establish these facts by itself; no unsigned local
record or caller-supplied assertion authorizes execution. The lock
must cover activation, maintenance and recovery; Docker administrators
can still change state outside it.

Before any boot or systemd integration, prove actual restart ordering,
readiness, ingress closure, encrypted off-host backup and isolated
restore using the existing recovery candidates. HST02's Docker restart
policy may start containers before this orchestration; it must never
implicitly open the edge. No services, systemd units, timers, backups
or public routes are installed or activated by HST05b.

## HST06a — private tunnel origin candidate

The [home Caddy candidate](../proxy/Caddyfile.staging-home) keeps the
five exact staging hosts and upstream ports, but uses a TLS Unix
domain socket instead of a TCP edge listener. Caddy's private local CA
must be trusted only by the connector; automatic host trust installation,
public ACME, redirects, HTTP/3 and the admin API are disabled. The
socket is owner-write-only (0200) inside an independently reviewed
restricted runtime directory. Strict SNI/Host matching and internal
route denial remain in force. The proxy discards or overwrites recognized forwarding
and Cloudflare identity headers. It intentionally uses a fixed proxy
address, not an asserted end-user IP; rate limiting and peer trust
require a separate application review.

The [tunnel configuration contract](../../scripts/staging-home-tunnel.mjs)
models five exact hostname rules, each with its own reviewed Access
application audience, explicit origin SNI/Host, private CA bundle
and TLS verification. The final rule is HTTP 404. No wildcard, path
exception, bypass, direct app port or production hostname is allowed.
Cloudflared must validate the Access JWT before proxying, not just
check for a header. The actual remotely managed configuration and
Access policies must be collected independently from Cloudflare;
the candidate generator is not an API client or an authorization gate.
References:
[Cloudflare tunnel protocols](https://developers.cloudflare.com/tunnel/concepts/routing/),
[origin parameters](https://developers.cloudflare.com/tunnel/reference/origin-parameters/),
[Caddy socket binding](https://caddyserver.com/docs/caddyfile/directives/bind).

Before activation:

- Verify connector version and effective service identity. The proposed
  restricted socket directory must be accessible only to the reviewed
  Caddy identity and privileged connector, not ordinary local processes.
  Verify actual socket mode, owner, TLS chain/SNI and rejection of an
  unknown host. Never disable TLS verification or export the CA private key.
- Verify Access policy default deny, exact test identities, no bypass,
  distinct audiences and connector token validation for every route.
  Use whole-host applications, with admin application authorization
  and step-up still enforced. Review native access separately; do not
  embed service credentials in clients.
- The application listeners still use loopback TCP ports. A private
  edge socket does not prevent a local process from calling those
  upstreams directly. Independently enforce the local caller boundary
  or redesign the upstream transport before external activation;
  do not claim Access protects the entire origin based on socket mode.
- Bind actual runtime acceptance, closed-ingress maintenance policy,
  DNS records, certificate renewal, cache bypass for authenticated
  content and external denial/authorized probes before publishing.
  No origin bypass, secret or token output, production DNS change,
  public listener or tunnel route is authorized by this candidate.

Offline contract tests:

```sh
pnpm test:tooling scripts/staging-home-tunnel.test.mjs
```

The tests do not contact Cloudflare. The original local-CA staging edge
and production proxy remain unchanged. Actual connector compatibility
with the socket, Access policy verification, host isolation and external
acceptance remain HST06b/HST07 gates.

Local development-host smoke on 2026-12-01 used Caddy 2.11.9, a
short-lived private socket and temporary loopback synthetic upstreams
with dynamically allocated ports. All five HTTPS routes and twenty
private-path denials passed, including spoofed forwarding/Access
headers, 0200 socket mode, mismatched SNI/Host, untrusted CA and a
production hostname rejection. The real Caddy service remained inactive.
This is a local smoke observation, not a Cloudflare or host acceptance.

## HST06b — Access audit and host isolation candidates

The [Access audit](../../scripts/staging-home-access.mjs) implements
read-only HTTPS GET requests to the fixed Cloudflare API. An operator
must supply independently reviewed account, tunnel, team, audiences and
exact per-host email allowlists privately; a scoped read-only API token
is passed in memory, never a URL, CLI argument or Git file. There is
no default credential, live CLI or automatic cloud change. The audit
requires the exact HST06a tunnel configuration, complete paginated
application and policy inventory, five distinct whole-host applications,
and one allow policy per host containing exactly the approved email
addresses. It rejects overlapping wildcard/path applications, destination
overrides, preflight bypass, service-token or bypass policies, shared
audiences and broad selectors. This deliberately narrow subset is not a
general Cloudflare policy evaluator. Unsupported provider shapes fail
closed. Review identity-provider/MFA settings, zone-scoped apps, DNS,
cache rules, and actual denied/allowed requests independently; the
account-scoped API inventory alone is not complete external evidence.

API references: [list applications](https://developers.cloudflare.com/api/resources/zero_trust/subresources/access/subresources/applications/methods/list/),
[list policies](https://developers.cloudflare.com/api/resources/zero_trust/subresources/access/subresources/applications/subresources/policies/methods/list/),
[get tunnel configuration](https://developers.cloudflare.com/api/resources/zero_trust/subresources/tunnels/subresources/cloudflared/subresources/configurations/methods/get/).
The auditor does not open ingress or grant deployment permission.

The [host filter candidate](../../scripts/staging-home-filter.mjs)
renders a separate inet nftables table, not a replacement for the
current firewall. It restricts local destination TCP ports 3000–3004
before destination NAT, restricts direct host access to the verified
staging bridge after NAT, and denies forwarding into that bridge from
other interfaces. Only root and the dedicated Caddy UID are permitted
host callers; root/Docker administrators and trusted containers remain
inside the trust boundary. The actual bridge name must match the
accepted default bridge derived from its full network ID. A custom or
unexpected bridge, additional attachment, privileged untrusted process,
host networking or unverified firewall backend is a NO-GO.

Do not install the filter while Dev uses the reserved ports. Before
application, independently verify the actual Docker bridge, Caddy UID,
existing firewall/Docker rules, NAT priority, local routes and recovery
console; run syntax and isolated runtime tests using nftables and
network namespaces. Verify denial from ordinary host users and foreign
containers, allowed Caddy traffic, preservation of Dev and SSH, reboot
persistence, and removal of the exact candidate table only. Do not flush
the global ruleset. Install and verify the guard before the app listeners
are created; a separate trusted activation mechanism must keep ingress
closed on any failure. The current laptop does not have nft installed,
so no actual firewall parser or enforcement test has been performed.

Offline tests:

```sh
pnpm test:tooling scripts/staging-home-access.test.mjs scripts/staging-home-filter.test.mjs
```

All HTTP tests use synthetic responses. No real token, Cloudflare
configuration or nftables rule is installed. Live audit, firewall
enforcement and the remaining trusted deployment/recovery integration
are mandatory before HST07 external acceptance.

## HST07a — persistent model and first-install integration

The [persistent model loader](../../scripts/staging-home-model.mjs)
uses the existing private HST03 input bundle and the exact canonical
six-component digest set. It renders all seven Compose layers using
the local Unix socket and a minimal environment. It reuses both the
integrated and home model validators, checks the state/mail overlays,
and never generates replacement credentials or invokes a daemon
mutation. The rendered model and environment contain secrets and must
remain in trusted memory; do not log exception details or serialize them.

The [first-install candidate](../../scripts/staging-home-install.mjs)
joins the HST04 signed release preparation, host preflight and
persistent model into a single ordered operation. It requires
explicit owner approval, an exclusive lock, trusted installed paths,
closed ingress, independent recovery and rollback evidence and a
fresh empty host inventory. It caches exact dependency digests,
rechecks the empty project, prepares the dedicated network and
verified isolation before any application listener, starts authenticated
dependencies, performs one explicit migration, and checks API/SMTP
and web readiness. Each Compose mutation is preceded by revalidation
of the private inputs, model and isolation. No implicit migrations,
seed, build, mutable image, down, volume deletion or automatic recovery.
An interrupted first installation requires independent assessment;
never assume the DB is empty or retry automatically. Ingress remains
closed even on success.

The default Compose adapter supports **rendering only**. The executor
requires trusted caller adapters for authorization, rollback evidence
collection, root-controlled filesystem, host lock, live commands,
bridge creation/firewall, health probes and durable acceptance
collection. No privileged live CLI or systemd unit is provided yet.
The actual trusted paths must be installed independently; never run
this from a user-writable checkout with elevated privileges.
The first-install recovery gate requires a separate restore drill
and actual empty-target proof rather than a fictitious existing backup.

Run the targeted tests:

```sh
pnpm test:tooling scripts/staging-home-model.test.mjs scripts/staging-home-install.test.mjs
```

The model test renders using Compose with synthetic private files
and nonexistent digests; the installer tests mock external operations.
No deployment, live image pull, migration, DNS route or production
approval follows from these tests. Before local activation, complete
the trusted adapters and review the precise signed release pair,
install/test nftables, and verify storage and recovery. External
acceptance remains a distinct gate after local acceptance.

## HST07b.1 — trusted host command boundary

The [trusted executor](../../scripts/staging-home-executor.mjs)
implements the real local Docker command adapter, exclusive operation
lock, exact short-lived owner approval and installed-path checks for
HST07a. The proposed installed code path is `/opt/ovranto/staging-home`;
private state, input bundle and the dedicated Docker configuration are
under `/etc/ovranto/staging-home`. All path ancestors must be root-owned,
non-group/world-writable and nonsymlinked. The private directories are 0700. The reviewed Docker, Compose plugin and Node executables must
be root-owned regular executable files. Installation must independently
verify the entire reviewed code tree before any privileged Node import;
runtime checks cannot make a user-controlled checkout safe.

The executor uses a local exclusive 0700 lock directory. Concurrent
operations fail rather than waiting or breaking the lock. A crash can
leave it behind; examine the actual runtime and recovery evidence before
manual removal. Approval is an independently created root-owned 0600
JSON record binding the exact first-install request, project and a
canonical UTC issue/expiry interval of no more than 24 hours. Under the
lock, a valid `install-approved.json` is renamed to
`install-consumed.json` before any installation command. Never create
approval automatically, overwrite a consumed record or retry an
interrupted first installation without review. This is an operator
authorization boundary, not a cryptographic release proof.

The adapter invokes only `/usr/bin/docker` with explicit local Unix
socket, fixed Compose files, exact profiles and project. It permits
five read-only render variants, three pinned dependency pulls, explicit
ordered service groups and the one-shot migration command. Everything
else is rejected. No shell, arbitrary Docker subcommands, dev project,
image build, volume deletion or broad Compose up/down. It uses a minimal
explicit environment, validates canonical component digests, and requires
a private Docker configuration directory containing only an empty
`config.json` (empty object followed by newline). The installed system
CLI plugin search paths remain within the independently reviewed host
trust boundary. No user-specific plugins or credential helpers are used.
Subprocess failures are redacted rather than logging raw Compose output.

Run offline checks:

```sh
pnpm test:tooling scripts/staging-home-executor.test.mjs
```

The tests include real Compose rendering through the allowlists with
synthetic inputs and a temporary Docker configuration; no daemon
mutation is performed. The real privileged adapter is not installed
or invoked on the laptop. This is not a complete first-install CLI:
HST07b.2 still needs the trusted signed-release/rollback evidence adapter,
root-controlled installation and credential flow, actual isolation and
recovery gates, health probes and durable acceptance integration.
No live authorization or production/ staging activation follows.

## HST07b.2 — signed rollback evidence binding

The canonical cross-era disposable rollback workflow now emits
`rollback-evidence.json` only after the verified two-release rehearsal
and cleanup succeed. It binds both exact source/builder/publisher
identities, both six-component immutable digest sets, repository ID,
workflow SHA, run ID and attempt. The rehearsal job retains its
read-only registry and attestation permissions. A separate dependent
GitHub-hosted job signs the successful same-attempt evidence with
GitHub artifact provenance, then uploads it under the exact run/attempt
name. Only this second job receives evidence-signing permissions.
No live host credentials or data appear in the evidence.

The [evidence collector](../../scripts/staging-home-rollback-evidence.mjs)
downloads only the exact signed artifact, rejects unexpected files,
verifies its SLSA provenance and the verified certificate's stable
repository ID, signer, source SHA, ref, run ID and attempt, and
validates the exact requested pair. It independently verifies both
signed releases using the existing verifier, requiring the same
immutable digest sets as the rehearsal. A green workflow alone,
a previous attempt, an expired/missing artifact or a local JSON file
cannot satisfy the gate. Older successful runs without this evidence
must be rehearsed again using a reviewed workflow commit containing
the new producer. Rerun all jobs if the signing job fails; rerunning
only failed jobs cannot reuse a prior attempt's unsigned artifact.

The collector plugs into HST07a's release-verification adapter.
It still requires a trusted command environment for the existing
GitHub CLI and immutable image pulls. The privileged credential
installation, exact host command adapter, live recovery and isolation
are separate prerequisites. Offline tests simulate GitHub artifacts and
verified certificates; they do not mint real attestations. After merge,
a fresh manual rollback workflow on main and live evidence verification
are required before installation. No deployment or public ingress is
authorized by this change.

## HST07b.3 — trusted GitHub and GHCR release commands

The [release command adapter](../../scripts/staging-home-release-commands.mjs)
connects the existing signed evidence collector to the trusted host
executor. It requires the active exclusive lock and consumed approval
for the exact release request. The adapter invokes only the reviewed
system GitHub CLI and Docker binaries without a shell or inherited
user configuration. It allows exact read-only metadata/CI/lineage
queries, run-scoped artifact downloads, provenance/SBOM verification,
and local-socket pulls and inspection of immutable release images.
No image pull is allowed before the signed rollback evidence is
verified; subsequent OCI commands are limited to its digest set.
The existing verifier still independently checks each signed receipt,
attestation and pulled image. No arbitrary GH command, publish,
container launch, repository mutation or registry push is allowed.

Credential provisioning remains an explicit operator step. Create
separate least-privilege credentials, scoped to reading the required
repository, Actions artifacts, attestations and GHCR packages. The
reviewed root-controlled `release-credentials` directory under
`/etc/ovranto/staging-home` must be 0700 and contain a root-owned
0600 `github-token` file and 0600 `registry.json` file with exactly
`username` and `token` fields. Do not reuse personal Dev credentials,
place tokens in command arguments, or commit them. Token permission
scope and lifetime must be independently reviewed; validating token
syntax does not establish its permissions. No real tokens are issued
or installed by this change.

Each subprocess uses a private temporary HOME, isolated GH config,
and a temporary Docker config containing only GHCR authentication.
The GitHub token is supplied only to the GH subprocess environment.
Registry authorization is base64-encoded, not encrypted, and is
protected by the root-owned private directory. Normal completion and
failure remove temporary credential directories; a crash can leave
one behind, requiring reviewed cleanup and credential rotation if
exposure is suspected. Temporary verifier workspaces must be private,
owned by the invoking user, canonical and below the expected `/tmp`
paths. Errors are redacted at the command boundary. The installed code
and root command environment remain part of the trust boundary.

Offline tests cover exact command shapes across artifact eras,
credential/environment isolation and rejection of unapproved images,
unsafe flags, alternate repositories and missing owner approval. No
live privileged adapter, real pull, token scope verification or signed
rollback execution is performed. A new successful rollback workflow
with its signed artifact, actual credential acceptance, firewall,
recovery, health checks and installed runtime remain required before
local activation.

## HST07b.4 — first-install firewall integration

The [isolation adapter](../../scripts/staging-home-isolation.mjs)
connects the existing firewall candidate to the guarded first-install
executor. It checks nftables availability and syntax, refuses an
existing staging table, then creates only the three stopped dependency
containers via the exact approved Compose command. No application
listener or migration is started at this point. The initial creation
uses Compose rather than manually creating a network with incompatible
ownership labels or configuration hashes.

It independently inspects the local Docker network, bridge interface,
project/service labels, pinned image references and port bindings.
Only the expected internal IPv4 bridge and staging containers are
accepted. Published application ports must bind to IPv4 loopback;
dependencies must have no published ports. Unexpected network members,
privileged containers, custom bridge identities or additional network
attachments fail the check. The three dependency container IDs and the
network ID/interface index must remain unchanged during installation.

The adapter submits the dedicated inet table as an exclusive creation
transaction. It checks syntax before applying and reads back the
stateless JSON ruleset, including chain hooks, priorities and policies.
The table includes the previous output/forward restrictions and an
input guard against non-loopback traffic to reserved application ports.
Before each subsequent mutation the executor rechecks the exact table
snapshot, network/container boundaries and Caddy UID. Drift stops the
installation. There is no global flush, rule replacement, automatic
network deletion or repair. Partial installation state remains for
independent review. Existing Dev must not occupy the reserved ports.
The root/Docker administrator and trusted application containers remain
inside the trust boundary; this is not protection against privileged
host administrators.

The live adapter uses fixed absolute Docker, ip, id and nft binaries
from the approved root-controlled environment, with no shell or user
configuration. It is available only during the exact approved install
under the exclusive lock. No standalone privileged CLI is provided.
Tests exercise synthetic kernel/Docker observations and the exact
command boundary, not kernel enforcement. nftables is absent on the
current laptop. Before installing or starting real containers, review
and test the actual nftables/Docker backend and NAT behavior in an
isolated network namespace; confirm Dev, SSH and management connectivity,
then establish firewall boot persistence before Docker can restart
application containers. The HST02 restart policy is not a firewall
boot dependency. Do not expose the origin until enforcement, reboot,
recovery, health probes and Access acceptance pass independently.
No firewall table, Docker network or runtime has been activated here.

## HST07b.5 — recovery review and local health gates

The [health adapter](../../scripts/staging-home-health.mjs) reuses the
existing integrated rehearsal API readiness, compiled mail transport
and four web application smoke probes. The trusted command executor
allows only these exact Compose exec commands, with the approved
project, profiles, file set and environment. It checks host isolation
before each probe, requires API and authenticated SMTPS before web
probes, and stops on the first failure. The mail probe sends one
synthetic message to the approved Mailpit fixture address and checks
To/CC/BCC denial. It is intentionally a first-install check against an
empty fixture inbox, not a recurring production health probe. Never
clear the inbox or retry blindly to force a passing result. All probes
remain local; they do not authorize ingress or external acceptance.

The [recovery gate](../../scripts/staging-home-recovery-gate.mjs)
requires a separately performed and owner-reviewed isolated restore
drill before the first-install executor can prepare isolation.
It reuses the existing [INF06 recovery candidates](../recovery/README.md)
rather than creating another backup engine. The proposed home pilot
review freshness is seven days, with the approved one-hour RPO and
four-hour RTO bounds measured during the drill. The exact release
request, UTC chronology and SHA-256 hashes of three redacted original
reports are checked. PostgreSQL, Redis security state and media must
all be covered; the reviewed repository must be encrypted and
independent of the laptop. A synthetic CI restore or local copy on
the same SSD is insufficient.

The proposed root-controlled evidence directory is
`/etc/ovranto/staging-home/recovery-review`, mode 0700, containing
exactly `review.json`, `postgres.report`, `redis.report` and
`media.report`, each root-owned 0600. The review must describe the
actual drill, not be generated automatically from a test fixture.
The owner independently validates repository isolation, key recovery,
the reports, realistic recovery-point and elapsed-time measurements,
media consistency, Redis security-state continuity, and absence of
live-target mutation. The adapter verifies the reviewed record's
shape, freshness, release binding and file integrity; it cannot prove
the truth of operator attestations or independently validate off-host
storage. No evidence is created or approved by the executor. Missing,
stale or mismatched evidence blocks the install. Re-review after any
relevant release or recovery configuration change.

Tests use synthetic evidence and command adapters. The existing
Compose render remains a real local read-only check. No backup,
restore, mail, migration or application is executed by this PR.
Actual off-host storage, a realistic restore drill, runtime probes,
durable acceptance recording, boot protection, fresh signed rollback
evidence and the final installed executor remain pending. No Staging
or Production GO follows from these tests.

## HST07b.6 — durable local acceptance and systemd check

The [acceptance collector](../../scripts/staging-home-acceptance.mjs)
is integrated into the guarded first-install executor after both
health stages and the final model/isolation checks. It records the
exact approved release request and rollback attempt, container IDs,
image IDs, Compose config hashes, network ID and stateless firewall
digest. The existing lifecycle contract validates the complete eight
healthy running services, pinned references and three owned volumes.
Raw Docker environment, credentials, report contents and logs are
not included. The root-owned 0600 receipt is published exclusively
under the private root-controlled directory, with file and directory
fsync. An existing receipt cannot be silently replaced.

The [inactive systemd check](../services/ovranto-staging-home-check.service)
verifies a running accepted runtime against the recorded identities
and firewall digest, including live bridge membership and loopback-only
port bindings. It neither starts containers nor creates or
restores rules. It is explicitly local-only and has no install target.
The receipt is not a boot or external ingress authorization. Runtime
health snapshots are not substitutes for functional probes or recovery
evidence. No receipt or systemd unit is installed on the host here.

The local browser trial demonstrated that a sole internal Docker
bridge did not publish its application ports on the tested rootless
daemon. A separate temporary browser network restored reachability;
that trial network is not the accepted home staging design. Resolve
the canonical network and firewall contract before activation.
Do not enable Docker automatic application restarts until a separately
reviewed project-specific boot guard and verified firewall restoration
are established. Avoid imposing a new dependency on the shared Dev
Docker service. This slice intentionally does not implement or claim
automatic reboot recovery. Actual systemd activation, firewall
enforcement and the final lifecycle executor remain pending.

## HST-A2.1 — private direct-address edge and manual runtime policy

This candidate supersedes the historical HST02 loopback publication,
HST06 host-port mapping, HST07b.4 firewall layout and automatic restart
descriptions above. The earlier evidence remains historical. Other
signed release, recovery, input, health and ingress gates are unchanged.

Observed on the notebook on 2026-12-05 after retiring the CI VM:
73.34 GiB free on /srv, Dev PostgreSQL/Redis/Mailpit healthy and no
persistent Staging resources in the privileged inventory. Docker
29.10.1 internal bridge port publication returned no port and
connection refused (HTTP 000). Direct host-to-container HTTP on
172.19.0.2:8025 returned 200. In a separate disposable network,
nftables output filtering allowed root and Caddy UID 997 to the
synthetic Mailpit service, returned HTTP 200 for Caddy, and rejected
the ordinary local user. The reported counters were five accepted
and two rejected packets. Both disposable containers and networks
were removed. These tests do not prove the full new ruleset or
actual Caddy proxy, cross-bridge enforcement or reboot persistence.

Use a fixed candidate subnet, gateway and disjoint dynamic pool,
shared by the Compose, proxy, firewall and runtime validators:

| Component                           | Address                              |
| ----------------------------------- | ------------------------------------ |
| Subnet                              | 172.30.240.0/24                      |
| Gateway                             | 172.30.240.1                         |
| API                                 | 172.30.240.10:3000                   |
| Website                             | 172.30.240.11:3000                   |
| Athlete                             | 172.30.240.12:3000                   |
| Trainer                             | 172.30.240.13:3000                   |
| Admin                               | 172.30.240.14:3000                   |
| Dependencies and one-shot migration | Dynamic 172.30.240.128/25 allocation |

The observed notebook interface and route prefixes (172.17/16,
172.18/16, 192.168.31/24, loopback) do not overlap the proposed range.
This is not a reservation. The trusted first-install host inventory
checks all current Docker network allocations, IPv4 routes across
routing tables and interface prefixes immediately before creation;
malformed or overlapping non-default ranges abort. Docker must
also accept the requested IPAM allocation. No automatic alternate
range or host routing change is permitted. Keep the existing
conservative reserved-port checks until the operator reviews them.

All services remain on the sole internal bridge with no host
port publication. The fixed five application endpoints are outside
the dynamic pool. Verify exact IPAM configuration, no bridge options,
container network membership, requested and running addresses, no
published port bindings and restart policy. Caddy's private Unix
TLS socket, five hostnames, strict SNI, header sanitization and
internal-path denial remain unchanged. Caddy proxies to the exact
five IPs on TCP 3000. No change to the application proxy-trust
environment, signed images, secrets or dependency configuration.

The candidate firewall exclusively creates its own inet table.
The output guard permits root on the accepted bridge, limits
Caddy UID to the five application IPs and TCP 3000, rejects all
other host-originated bridge traffic, and rejects Caddy traffic
to the dedicated subnet over any different interface. The input
guard drops new traffic from the staging bridge to host services;
the forward guard drops traffic crossing the bridge boundary in
either direction. Container-to-container traffic in the same
bridge remains necessary for API/dependencies. Root and Docker
administrators remain trusted. These are scoped rules, not a
global host firewall or automatic response to live rule deletion.

All eight long-lived services now use restart: no, as does the
explicit migration. A Docker or host restart cannot automatically
start these containers through Docker restart policy. The
restricted lifecycle contract requires a trusted isolation check
before each resume start and before the final runtime probe.
Maintenance can still stop the existing runtime even if the
firewall has failed. The local acceptance schema is version 2;
old version 1 evidence is refused, not silently upgraded. No
automatic boot service or firewall restore is installed. A later
review must implement and test the real trusted resume adapter,
firewall restoration/verification, ingress closure, runtime
reboot acceptance and behavior if a rule disappears while running.
A privileged administrator can always bypass this policy.

Actual disposable desktop Docker 29.10.1 test: the proposed IPAM
allocation and static .10 endpoint were accepted; no published
ports; restart policy no; initial HTTP 200 and HTTP 200 after
stop/start on the same static IP. Existing Dev was left untouched.
This test used an existing Mailpit image on its native TCP 8025,
not the signed API/application images or full nftables rules.

Before local activation, repeat the new full firewall rules in
a disposable environment on the notebook (Caddy app access,
Caddy dependency-port denial, ordinary-user denial, other bridge
denial, container-to-host denial and controlled cleanup). Validate
actual Caddy TLS/socket behavior, trusted installer path, current
signed rollback evidence and independently reviewed off-host
recovery. No persistent Staging, DNS, firewall or deployment
configuration was changed by this PR; production and public
ingress remain NO-GO.

## HST-A2.4 — explicit guarded local resume candidate

This section supersedes the version 2 acceptance record and deferred
resume adapter in HST-A2.1. The new
[resume executor](../../scripts/staging-home-resume.mjs) and
[manual unit](../services/ovranto-staging-home-resume.service)
are inactive candidates for a reviewed root-owned installation.
They are not an automatic boot service. The unit has no Install
section or restart policy. Docker container restart policies remain
no. Do not enable an automatic unit or publish any edge.

The first-install acceptance record now uses schema version 3 and
binds the accepted Caddy UID, exact container identities, signed
image references, network ID and the stateless firewall digest.
The digest excludes only kernel allocation handles and metainfo,
canonicalizes object keys, and retains rule order and expressions.
Versions 1 and 2 are rejected. A new trusted acceptance record is
required; no automatic upgrade of evidence is allowed.

The root operator must independently close the reviewed edge
and remove its runtime directory before invoking resume.
The executor refuses an existing /run/ovranto-staging-home-edge
path, including a symlink. It does not stop shared Caddy or
Cloudflared, audit current external Access routes, or prove the
absence of an unrelated proxy. That is a separate operator gate.

The operator provides a root-owned 0600 resume-approved.json in
the existing private 0700 directory. The record contains exactly:

- schemaVersion: 1; project: ovranto-staging-home;
  confirmation: RESUME_ACCEPTED_LOCAL_STAGING.
- receiptSha256: SHA-256 of the JSON.stringify representation of
  the parsed trusted local-acceptance.json.
- bootId: current /proc/sys/kernel/random/boot_id; approvalId:
  independently generated unique UUID.
- issuedAt and expiresAt: canonical UTC ISO timestamps, valid now
  and spanning no more than one hour.

The approval is claimed once under the same exclusive operation
lock as first install. An exclusive consumed record is linked,
the source removed and the private directory fsynced. Duplicate
approval IDs, stale boot IDs, mismatched receipts, expired approval
or missing fresh release-bound recovery review refuse operation.
A crash or failure can require new owner review; never clear a
stale lock or fabricate approval automatically.

Inspect the exact accepted runtime, current UID, bridge and static
IPAM, volume inventory, published ports and restart policies.
If the staging table is absent, restore only that table, once,
while every accepted container is stopped. Dry-run syntax, recheck
the exact state, apply and compare the resulting semantic digest
to the accepted record before any container starts. An existing
changed table, subsequent disappearance, changed bridge or UID
fails closed. No global flush or replacement of a drifted table.
If the bridge does not exist after boot, stop and require review;
never silently create another network.

Only exact accepted container IDs may be started, in dependency,
API and frontend order. Recheck isolation before start and
through bounded health polling; use the existing allowlisted
in-container API, mail and frontend probes. No Compose up, pull,
build, migration, rollback, restore or ingress mutation. The
explicit manual unit additionally requires the installed
root-controlled Node executable and exact trusted code and inputs.
Failed resume preserves partial runtime for operator inspection.
The candidate does not continuously monitor firewall after return
or automatically stop previously started containers on later drift.
Real reboot, actual systemd sandbox, rule re-creation digest
stability and recovery acceptance remain required before any
automatic boot authorization.

See [notebook network and edge observations](../../docs/audits/notebook-staging-network-edge-2026-12-05.md).

## HST-A3.1 — canonical signed release pair

The hosted rollback rehearsal accepts a distinct explicit
REHEARSE_CANONICAL_FULL_STACK_ROLLBACK confirmation when both
artifact identities are canonical. The cross-era confirmation
continues to require a legacy previous artifact. Neither mode
infers artifact identity, falls back on verification failure, or
relaxes the stable repository ID, exact signer, distinct image
digest, lineage and signed run-attempt evidence checks.

Observed on 2026-12-05: the December 1 builder run 46718979943
and publisher run 46721020090 (source and publication commit
8a1d9e6b15ba77746b4c44b7d4416dff93063a07) both succeeded.
The original manifest and receipt were downloaded and verified
against their exact canonical signer certificates, repository ID,
source commit and run identities. The six-component receipt
binding passed. A legacy identity verification was correctly
rejected. OCI signatures, registry pulls and actual rollback
compatibility were not independently re-tested in this audit.
The old rollback run 46729835171 has no retained evidence
artifact and cannot authorize home installation.

The observed main at audit was
6534da26f1c7d3775e94a9b728ee885049815851, 198 commits ahead
of the December 1 source. This is a candidate comparison,
not proof of migration compatibility or a deployment approval.
A fresh reviewed exact main commit with both successful push CI
workflows must be built and explicitly authorized for publication.
Use the new canonical rollback confirmation and independently
verify signed rollback evidence for the exact release pair.
The release and recovery gates remain mandatory.

The repository API reported public visibility at audit time.
Review the intended repository/package visibility before publication;
this change does not modify visibility, dispatch workflows, publish
images or activate Staging.

### Canonical rollback model boundary

The first canonical rollback attempt (run 47538310129) failed
before any success marker. Its generic failure message did not
identify the precise failing operation. Independently reproduced
a deterministic defect using the signed December 1 receipt:
the shared executable Compose renderer still required the legacy
previous image namespace even in canonical rollback mode.
The rollback orchestrator now passes both independently validated
artifact-era identities explicitly. The renderer rejects mismatched
or reverse-era input before rendering, including in render-only
fixtures. Existing legacy-only callers retain their default.
Progress messages distinguish signed-pair verification, isolated
model rendering, runtime rehearsal and evidence publication;
they do not print exception bodies or private configuration.
The corrected rehearsal still requires the actual hosted run
and signed evidence; no new application build is required for
this orchestration-only change.

## HST-A3.4 / HST-A4.1 — actual recovery and manual first-install entrypoint

See the [December 5 recovery audit](../../docs/audits/notebook-staging-recovery-2026-12-05.md)
for actual two-machine synthetic restore and signed rollback evidence.
These results are not automatic owner approval or production recovery
acceptance.

The manual entrypoint `scripts/staging-home-first-install.mjs install-local`
now connects the existing trusted executor and first-install
orchestrator. It accepts no alternate request path, arbitrary
arguments or command overrides. It must be installed in the reviewed
root-owned tree at `/opt/ovranto/staging-home` and launched as root
with the reviewed system Node and a clean environment. It reads the
exact unexpired root-owned installation approval; the executor
revalidates it under the exclusive lock before consumption. The
executor now connects actual host inventory, verifies its system
binaries and refuses the local edge directory or an existing
acceptance record before and during installation. It does not stop
shared Caddy or cloudflared and cannot establish remote Cloudflare
closure; the owner must independently close and review ingress.

Only after root-owned code, private inputs, empty Docker config,
release credentials, reviewed recovery reports, current host
inventory and explicit install approval are present may an owner
invoke the entrypoint. A failure leaves existing resources and the
consumption record intact for inspection; never blindly retry.
Do not install or launch directly from a user-writable checkout.
No automatic boot, external ingress, rollback or restore is enabled.

### First-install failure diagnostics

The manual entrypoint reports fixed phase identifiers before each
operation, including each signed release verification, model rendering,
dependency pull, isolation preparation, migration and health probe.
The last phase in a failed run is the operation being attempted,
not proof that it completed. Exception bodies, commands, environment
values and raw Compose output remain suppressed.

The first notebook attempt on December 5 consumed its approval and
failed without a local acceptance record. Subsequent read-only host
inventory found no staging containers, volumes, network or firewall
table. The 12 cached release images matched the published manifest
identities; all five Compose renders and the dependency command
allowlist passed. The three pinned dependencies were cached and Dev
remained healthy. The original failure location was not established.

Preserve the consumed approval and incident logs. A new installation
requires owner-reviewed empty-target inventory, an approved trusted
code update, and fresh explicit authorization. Phase logging alone
does not fix the original failure or relax any trust gate.

### Failed-install review boundary

The read-only entrypoint `scripts/staging-home-failed-install.mjs review-local`
is restricted to the trusted root-owned installation. It checks for an
inactive local edge, no pending approval or operation lock, absent local
acceptance, empty staging resources, no staging firewall and a valid
release-bound recovery review. Its only output on success is a projected
review candidate with the consumed approval SHA-256, target source SHA,
unknown original failure cause and explicit false authorization flags.
An expired consumed approval remains historical evidence.

This is a point-in-time inventory, not a reservation, retry, archive
operation, or remote Cloudflare audit. It does not clear the consumed
approval, create a new approval, delete resources or invoke installation.
A partial installation, stale lock or accepted runtime requires separate
owner assessment. Keep original incident logs and the spent approval;
any archive operation and subsequent installation require independent
review and fresh authorization. Existing installation gates remain
unchanged.

### Signed installer code bundle — package and review

The manual main-only workflow
`.github/workflows/staging-home-code-bundle.yml` packages the exact
reviewed commit's tracked `scripts/` and `infra/` trees. Both exact-commit
main CI workflows must succeed before packaging. The workflow signs
the manifest using GitHub artifact attestation. The manifest binds
the repository ID, source commit, workflow run and attempt, archive
size and SHA-256. It contains no runtime credentials, private inputs
or approval records. This is a code package, not an application release.

After a successful manually dispatched workflow, independently review
the exact source, run and attempt; obtain the two artifact files
`installer-code.tar` and `manifest.json`. Use an independently reviewed
copy of the verifier, **not a verifier extracted from the candidate
archive**. With ordinary user permissions and GitHub CLI authentication:

```sh
node scripts/staging-home-code-bundle.mjs verify <source-sha> <run-id> <attempt> <artifact-directory>
```

The verifier checks the cryptographic GitHub certificate using the
existing exact signer/repository/commit/run/attempt contract and
compares the signed manifest with the archive bytes. It never extracts,
imports or runs the archive. It does not inspect archive member safety,
establish version monotonicity, change the installed tree or authorize
deployment. Its successful result deliberately reports both installation
and deployment authorization as false.

A verified package is input for independent administrator review.
The code installation/upgrade policy, including archive member validation,
anti-rollback, durable recovery and ownership checks, requires a separate
approved administrative procedure. Existing operational controls,
consumed approvals and incident state remain unchanged. No automatic
updater or privileged installation capability is introduced here.

### Forward-only installer package review

The signed package verifier also supports an independent source review:

```sh
node scripts/staging-home-code-bundle.mjs review <target-sha> <run-id> <attempt> <artifact-directory> <current-sha> <reviewed-local-repository>
```

Use an independently verified current installer revision and a trusted
local Git repository containing both exact commits and sufficient
history. The target must be a strict descendant of the current commit;
an equal, older, unrelated or unavailable revision is rejected. The
review checks the tracked scripts and infrastructure tree for regular
files with supported paths and modes, and regenerates the tar archive
from the trusted Git objects using the same explicit tar umask as the
packaging workflow. The signed archive must match these bytes exactly.
No candidate archive is extracted or executed.

Git version, attributes or configuration differences may prevent
byte-for-byte reproduction; such differences require independent
review rather than weakening the check. A shallow checkout may not
contain sufficient ancestry. These checks do not prove that the
operator supplied the actual installed revision and do not constitute
a persistent anti-rollback state or installation authorization.
Actual signature verification against a hosted package remains a
separate acceptance step. No host code or approval is changed.

### Installer version audit model

The pure `staging-home-code-history.mjs` model defines version history
schema 1. An independently reviewed manual baseline is followed by
signed-package records with the exact source SHA, archive SHA-256 and
size, UTC recording timestamp, workflow run/attempt and review
fingerprint. Current and previous records are derived from the ordered
history. Duplicate revisions, reused workflow attempts, invalid
timestamps and unexpected fields are rejected.

History inspection requires an independently authenticated expected
history fingerprint. A checksum supplied alongside an untrusted
history is not a trust anchor. Candidate assessment binds the
current/target source identity, archive identity, workflow attempt
and review fingerprint to the independent package review. It refuses
inconsistent or repeated candidates. Review flags and fingerprints are
not themselves cryptographic proof; the operator must independently
authenticate the history, establish the actual installed revision and
reverify the package and Git ancestry.

This model performs no writes and does not append a successful update
record before actual independently confirmed installation. Persistent
trusted state, crash consistency and the administrator's recovery
procedure remain separate requirements. A recovery must not silently
reset the history anchor, bypass forward-only checks, or change
application release or database migration state. No automatic
downgrade, deployment or privileged updater is introduced.

### Interrupted installer update: audit-only state classification

The pure `staging-home-code-state.mjs` classifier compares an
independently anchored history, an independently collected observation,
and an optional pending package review. It does not inspect the host
or persist any state.

| Observation                             | Pending review | Classification               |
| --------------------------------------- | -------------- | ---------------------------- |
| Matches recorded current version        | None           | AUDIT_OBSERVATION_CONSISTENT |
| Absent, unknown, or different           | None           | INDEPENDENT_REVIEW_REQUIRED  |
| Matches recorded current version        | Valid          | PENDING_BASE_OBSERVED        |
| Matches candidate version               | Valid          | PENDING_CANDIDATE_OBSERVED   |
| Absent, unknown, or different from both | Valid          | PENDING_STATE_UNCERTAIN      |

A matching observation is not an authenticated installed-state claim.
The pending review must bind the exact externally anchored history and
the reviewed candidate. Stale anchors and inconsistent review evidence
are rejected. No classification grants permission to install, recover,
retry, alter approvals or deploy. In all cases the administrator must
independently review the original evidence. Durable trusted state and
the operational recovery procedure are not implemented by this model.

### Package-review acceptance boundary

The [2026-12-05 installer package acceptance audit](../../docs/audits/notebook-installer-package-acceptance-2026-12-05.md)
records the real signed-package review and fixture-level audit results.
The package-review development slice does not close trusted host state,
administrative change acceptance or the failed first-install incident.
These remain independent NO-GO gates; no new execution procedure is
provided by the audit.
