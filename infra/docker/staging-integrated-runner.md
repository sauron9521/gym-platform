# INF09b.3c — manual signed integrated rehearsal runner

The manual workflow `staging-integrated.yml` connects the existing signed
release verifier and disposable integration model. It is restricted to
the repository's main branch, a GitHub-hosted runner, workflow dispatch
and explicit integrated-rehearsal confirmation. The previous signed
full-stack workflow remains available and unchanged.

## Operator inputs

After review, merge and green CI, open **Manual signed integrated staging
rehearsal** in GitHub Actions, select main and provide the exact approved
source SHA, release run ID, publisher SHA and publish run ID. Select
`RUN_SIGNED_INTEGRATED_REHEARSAL` explicitly instead of the default
`NO_INTEGRATED_RUN`. The prior INF08 evidence is historical; its named
artifact must still be available and all signatures and image identities
must pass again. The workflow has read-only permissions and removes
registry credentials in an always step. It does not select latest tags,
build application images, or contact any VPS.

## Ordered runtime checks

1. Verify the signed source and publisher evidence, latest exact main CI,
   both signed files, all twelve OCI attestations, and six image identities.
2. Create a fresh random project and private synthetic inputs. Render and
   validate all six Compose files; check the effective model again before
   pulling the three pinned public dependency images.
3. Start only PostgreSQL, Redis and Mailpit with bounded wait and health
   checks. No builds, automatic pulls, published ports or external volumes.
4. Explicitly run the verified migration image once with no dependencies
   and no automatic seed. A failed migration stops API and web startup.
5. Start only API; verify its readiness and use the existing compiled NestJS
   transport probe to check authenticated SMTPS, exact captured message and
   To/CC/BCC refusal. Mail credentials and the disposable CA come from the
   integration fixture, not an external provider.
6. Start the four web services. Check their expected HTML routes, nonroot
   execution and three API rewrites.
7. Remove only the validated random project and its named volumes, even on
   a startup/probe failure. Remove temporary inputs. Cleanup failure fails
   the run; downloaded images may remain in the ephemeral runner cache.

All command outputs containing private values are captured rather than
printed. Progress and failure messages are generic. The environment
identity checks are a guard against accidental misuse, not cryptographic
proof of execution location. The runner assumes a trusted checked-out
workflow and exclusive disposable Docker daemon; it must not be used as
a persistent-host loader.

## Evidence and limits

The existing Compose render fixture still exercises eight negative model
cases. The new offline tests exercise the orchestration with injected
adapters: authorization, exact startup order, preflight/verification
failures, dependency/migration/API/SMTP/web failures and cleanup failure.
They do not prove the actual runtime. The first [manual signed integrated workflow run](https://github.com/sauron9521/gym-platform/actions/runs/46183171872)
passed on 2026-11-28, with runner-only evidence in
[issue 351](https://github.com/sauron9521/gym-platform/issues/351#issuecomment-7244879947).
The former INF08 run alone was not evidence for this newer integration.

The successful single-release run confirms migration, API readiness with
authenticated dependencies and NestJS authenticated SMTP for that candidate.
Full authenticated user journeys, private HTTPS edge, VM/systemd,
durability under host failure, current vulnerability review and
cross-release rollback remain separate gates. No real credentials,
provider provisioning, production deployment or Beta GO is authorized.
