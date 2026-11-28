# INF09b.2b — authenticated staging SMTPS candidate

Standalone disposable mail dependency; no actual provider or host deployment.
Reuse the digest-pinned Mailpit image and certificate generator from the
existing full-stack rehearsal, plus the private synthetic environment
contract. The candidate requires implicit TLS on port 465 and password
authentication, permits only the exact synthetic recipient, and does not
configure relaying or forwarding. It publishes neither SMTP nor HTTP ports.

## Verification

```sh
node scripts/staging-smtps-fixture.mjs
```

The fixture creates its own random project, 0700 temporary directory,
0600 synthetic env file and one-day self-signed certificate for mailpit.
The SMTP password is taken from that fixture only. The temporary
authentication file and key are readable by the nonroot container via
individual read-only bind mounts; their host parent directory restricts
access. These files are not a production credential storage model.
A Docker administrator can inspect the probe environment.

Before startup the script checks the resolved Compose model, exact image,
command, bind paths, absence of extra environment, ports or mounts, and
project-local internal network. Only the two digest-pinned public images
(Mailpit and the Python probe) are pulled. The probe uses Python standard
library smtplib and ssl, with explicit certificate verification contexts.
It checks:

- Untrusted certificate and incorrect DNS name are rejected separately.
- Plain SMTP and unauthenticated or wrong-password SMTPS are rejected.
- Correct password and verified TLS allow a message to the test recipient.
- The server rejects an out-of-scope envelope recipient.
- Exactly one expected message is captured in Mailpit.

The server and probe run nonroot with read-only root filesystems and no
capabilities; the server uses bounded temporary storage. The Go regex
absolute anchors avoid Compose dollar-sign interpolation. The fixture
deletes only its random project and temporary credentials, and prints
a fixed pass/fail result, not exception details or private configuration.

Mailpit configuration references:
[SMTP authentication](https://mailpit.axllent.org/docs/configuration/smtp-authentication/)
and [password files](https://mailpit.axllent.org/docs/configuration/passwords/).

## Remaining boundaries

The probe tests the server protocol, not the compiled NestJS transport.
The prior full-stack rehearsal covers application SMTPS and the To/CC/BCC
allowlist without SMTP authentication. The signed application stack must
still prove authenticated application mail delivery with explicit CA trust,
the restricted dependency model, and no external relay. The Mailpit HTTP
API is unauthenticated inside this disposable network and must not be
exposed or reused as a real mail service. Real SMTP credentials, provider
trust chain, renewal, independent access policy and secret rotation are
pending. No real mail is delivered, no VPS is ordered, and no live service
or migration is authorized. Production and Beta remain NO_GO.
