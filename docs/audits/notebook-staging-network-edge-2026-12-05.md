# Notebook Staging network and edge observations — 2026-12-05

Scope: HST-A2.2 and HST-A2.3, actual notebook disposable tests
following [#1396](https://github.com/sauron9521/ovranto/pull/1396),
source `0fe34d78b2c655f36e8681a2be1d03746e114bb8`.
Neither observation is persistent installation, boot or ingress
authorization. Dev services remained healthy throughout.

## HST-A2.2 — firewall

Local log completed at 16:56:26 Kyiv time.
SHA-256 of the original retained log:
`d82af1f217ac44633c983372a41ce5410200c459bc6bab485b2f620432051688`.
The candidate subnet was free in the observed Docker and route
inventory. Test app 172.30.240.10:3000 and dependency
172.30.240.128:8025 used synthetic Mailpit; isolated client
containers used an existing local image. Seven rules from the
candidate were applied in a uniquely named temporary table.

| Observation                                      | Result |
| ------------------------------------------------ | ------ |
| Root application and dependency baseline         | PASS   |
| Caddy dependency and ordinary user app baseline  | PASS   |
| Same bridge and synthetic host listener baseline | PASS   |
| Caddy app access, root dependency access         | PASS   |
| Caddy dependency and ordinary user app denial    | PASS   |
| Same bridge app and dependency access            | PASS   |
| Other internal bridge to app denial              | PASS   |
| Container to synthetic host listener denial      | PASS   |
| Static address and Caddy access after stop/start | PASS   |
| Ordinary user still denied after stop/start      | PASS   |

Counters: Caddy allow 10, root allow 11, bridge output reject 26,
host input drop 3, wrong-interface reject 0 and both forward
drops 0. Thus the other-bridge outcome was observed but the
independent action of the two additional FORWARD rules was not
demonstrated. Dependency test used HTTP 8025, not actual database
or Redis authentication. The initial post-start connection refusal
was retried successfully. Cleanup status and test exit were zero;
the line-25 ERR message came from waiting for the terminated
synthetic HTTP server. The route and listener disappeared.

## HST-A2.3 — Caddy and TLS

Local log completed at 17:02:58 Kyiv time.
SHA-256 of the original retained log:
`228bbd74308fc557f18a940316c26f33effd0c3ebfa69aac86cdef3934d9b0cf`.
Caddy 2.11.9 ran as UID 997. The exact candidate Caddyfile
was hash-checked; only the temporary Unix socket path was
substituted. Five synthetic Mailpit containers occupied the
expected static addresses; no real signed application ran.

| Observation                                          | Result   |
| ---------------------------------------------------- | -------- |
| Candidate scoped firewall and Caddy validate         | PASS     |
| Socket owner Caddy mode 0200; runtime directory 0700 | PASS     |
| No Caddy TCP or UDP listener                         | PASS     |
| Verified local CA TLS, all five staging hosts        | 5/5      |
| Internal and metrics denial across five hosts        | 20/20    |
| Mismatched SNI/Host                                  | Rejected |
| Untrusted CA and production hostname                 | Rejected |
| Ordinary user Unix socket access                     | Rejected |
| API outage isolated; recovery verified               | PASS     |

The functional test exit was zero, but cleanup status was one:
find running as Caddy could not return to the ordinary user's
home directory. The script printed INCOMPLETE/FAIL, not an overall
PASS. Follow-up inspection showed the exact temporary directory,
socket, Caddy process and test route absent; Docker and Cloudflared
active, default Caddy service inactive, all three Dev containers
healthy. Cleanup was corrected to run find from /; no repeat of
the corrected script was performed. Do not rewrite the original log.

## Acceptance boundary

These local synthetic results support the direct-address design
and private TLS socket. Header sanitization was not repeated
against an echo upstream in this run. Actual Cloudflare connector
TLS/Access configuration, signed application health, off-host
restore, root-owned installation, real reboot and independent
FORWARD counters remain unaccepted. HST-A2.4 adds the guarded
manual resume candidate; no host reboot or service installation
is implied. No live Staging, DNS, credentials, persistent
firewall or existing Dev state changed.
