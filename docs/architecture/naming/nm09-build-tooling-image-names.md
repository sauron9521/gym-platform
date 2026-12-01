# NM09.4–NM09.5 — Build, tooling and mutable image naming

Reviewed main [`57a60431`](https://github.com/sauron9521/gym-platform/commit/57a604315822fcfe6b795a81b68f8605ef567326), after NM09.2–NM09.3 (#1149 merged; exact-head CI, Web / Integration E2E and advisory static CI analysis passed). Implement bounded R2/R3/R6 from [NM09.1](nm09-infrastructure-naming-audit.md); retain R5/R7–R15 operational contracts.

| Legacy build-only input | Preferred input            |
| ----------------------- | -------------------------- |
| GYM_WEB_STANDALONE      | OVRANTO_ATHLETE_STANDALONE |
| GYM_LANDING_STANDALONE  | OVRANTO_WEBSITE_STANDALONE |
| GYM_TRAINER_STANDALONE  | OVRANTO_TRAINER_STANDALONE |
| GYM_ADMIN_STANDALONE    | OVRANTO_ADMIN_STANDALONE   |

Both aliases remain readable by the existing app-local Next config; explicit differing values fail closed. Preserve exact lowercase true semantics, default disabled and outputFileTracingRoot. All four Dockerfiles supply canonical build flags. Old invocations remain valid; do not remove compatibility readers without a separately reviewed retirement. Turbo build and typecheck task env lists hash all eight names and pass them through strict environment filtering. Add the previously omitted LANDING_ENABLE_I18N_ROUTES to build inputs because it affects Website output; do not change the locale publication policy or migrate unrelated LANDING_* variables here.

Internal controlled fixture keys are renamed atomically: OVRANTO_VITEST_DOM_RENDERER across four app Vitest configurations, shared renderer setup and assertions; OVRANTO_TURBO_TEST_ENV/FAIL in the pre-push synthetic runtime test; OVRANTO_SHADOW_PRIVATE in the isolated monitoring fixture. Synthetic secret marker values, label selection, monitoring rules, fixture resource names, test isolation and gate behavior remain unchanged. No secret values were read.

| Mutable image tag before                       | After                                     |
| ---------------------------------------------- | ----------------------------------------- |
| gym-platform-web:pilot                         | ovranto-athlete:pilot                     |
| gym-platform-landing:pilot                     | ovranto-website:pilot                     |
| gym-platform-trainer:pilot                     | ovranto-trainer:pilot                     |
| gym-platform-admin:pilot                       | ovranto-admin:pilot                       |
| gym-platform-api:runtime-ci / migrate-ci       | ovranto-api:runtime-ci / migrate-ci       |
| gym-platform-api:runtime-local / migrate-local | ovranto-api:runtime-local / migrate-local |

Coordinate build commands, smoke defaults, CI consumer commands, Compose image declarations and active operator documentation. Existing local old tags/images are not deleted, moved or retagged; an explicit image argument to the smoke script remains supported. Local mutable pilot users must build the new tag before starting a new pilot with updated source; this change does not authorize restarting any active stack. Runtime/migrate target identities, Dockerfiles for API, image digest overrides, signed release components (including web/landing), release artifacts and GHCR repository names remain unchanged.

Exact source comparison after substituting the eight approved tags proves CI workflow and two Compose files are otherwise byte-identical. Workflow files/names/job IDs/required gate conditions unchanged. Release-artifacts, release-full-stack, publish-ghcr, publish-full-stack-ghcr, digest Compose overlay and local Compose project file are byte-identical to the reviewed main. All project names, service aliases, ports, networks, volumes and paths preserved. No Docker Compose up/down, data migration, active resource rename or production deployment authorized by this PR.

## Acceptance

Regression tests import the real Next configurations for all four clients with canonical-only, legacy-only, equal, unset, false, blank, uppercase and conflict cases; assert both hashed inputs and Docker/CI/Compose source consistency. Actual Turbo dry-run hashes verify each flag affects build/typecheck and locale publication affects Website build. Offline Compose config checks validate API, full-stack and monitoring fixture configuration with synthetic values. Root tooling includes new tests and unchanged required-gate and release contracts. Fresh application tests passed: Athlete 412, Admin 76, Trainer 204 and Website 84 (776/776); four app typechecks passed. Full root tooling passed 574/574 across 84 files, documentation 3/3, workspace and ten client architecture profiles with zero errors. All four standalone Docker builds and smoke suites passed, plus fresh API runtime and migration image builds and non-root/content/CLI checks (six image targets in total). Compose config, pinned Alloy/Prometheus offline validation and rule tests passed. Actionlint initially could not read the private worktree mount as its default container user; rerun with the local UID/GID passed. Builds and smoke checks used distinct local tags and isolated fixture networks, not active pilot or release deployments. No database migration or full browser/device E2E was run.

Next NM09.6: operational/observability/backup compatibility inventory and cutover runbooks, no actual cutover; NM09.7 scoped acceptance. NR009 and standalone alias retirement, active Compose projects, stateful resource identities, metrics/systemd/backups, NM10 repository/GHCR and NM11 persisted/external identity remain independently gated. INF09/staging restore/release/Beta NO-GO unchanged.
