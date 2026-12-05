# Notebook installer package acceptance — 2026-12-05

Status: real signed-package review PASS; version-audit fixture PASS;
interrupted-update classification unit tests PASS. Host update and
first-install acceptance remain NO-GO.

## Accepted scope

| Evidence                                                                | Result                                                                                   |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Signed bundle workflow                                                  | [47559088401, attempt 1](https://github.com/sauron9521/ovranto/actions/runs/47559088401) |
| Bundle source                                                           | 0fb16809b2635333ab04622969d33979e7d7bcc0                                                 |
| Reviewed baseline source                                                | d16be04c1b7d7fa320e6cf869ab326ea52346eea                                                 |
| Archive SHA-256                                                         | d97c575b1244c6e5886db3db5536a59f1ad03a1f63ba8c34a6d4a0cba6385228                         |
| Archive bytes                                                           | 2048000                                                                                  |
| Tracked files                                                           | 346                                                                                      |
| Independent signature and byte comparison                               | PASS on desktop                                                                          |
| Strict forward ancestry                                                 | PASS after fetching sufficient Git history                                               |
| Modified archive, older and equal revisions                             | Rejected                                                                                 |
| Version-audit model                                                     | Real signed package with synthetic baseline and history                                  |
| History tampering, truncation, duplicate candidate and attempt mismatch | Rejected in fixture                                                                      |

PRs #1403, #1404, #1405 and #1406 are merged. They supply package
creation, signature and content review, forward-source comparison,
audit history and interrupted-state classification. The final
classifier is tested against synthetic observations; it does not
authenticate a real installed state. The original archive does not
contain the subsequently merged audit and classifier changes.

## Explicit outstanding requirements

The following are acceptance requirements for a separately reviewed
administrative change, not execution instructions:

- Independent evidence of the actual installed tree and its provenance.
- Authenticated, durable history anchor with protected custody.
- Defined behavior for missing, stale, inconsistent or corrupted history.
- Crash-consistency acceptance covering interruptions and ambiguous state.
- Preservation of incident evidence and all existing approval boundaries.
- Independent review of the exact new package and of the administrative
  change, before any modification of the installed code.
- Post-change verification by an authorized administrator, including
  preservation of development services and absence of unintended runtime
  or network changes.

Do not treat the locally reproduced archive, fixture history, classifier
or successful GitHub job as satisfying these requirements. No automatic
installation, recovery, history reset, approval change or deployment
is introduced. A refused administrative operation remains refused.

## Incident and release separation

The first local staging installation failed; its cause remains unknown.
The original spent authorization remains historical incident evidence.
Package acceptance neither resolves the incident nor authorizes another
attempt. The currently reviewed installer baseline and the application
release source are separate identities. Application recovery evidence
is documented in [notebook staging recovery](notebook-staging-recovery-2026-12-05.md);
it covers synthetic empty staging only, not Beta or production.

## Decision

Conclude the package-review development slice. Do not create additional
abstract models solely to advance the checklist. Actual trusted host
state and the separately authorized administrative process are the
remaining dependencies; keep them open and do not record host
acceptance without evidence. Refer to the
[home staging architecture and gates](../../infra/docker/home-hosted-staging.md)
for the existing operational boundaries.
