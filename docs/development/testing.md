# OVRANTO testing conventions

## Test runner

- Vitest 5 is the unit and contract test runner for API, Web, Landing, Admin,
  Trainer, Mobile, shared packages and root `scripts/*.test.mjs`.
- Node-only contracts share `tooling/vitest/node.mjs` and use explicit include
  patterns in per-workspace config files. The mobile React Native component
  runner stays separate (`apps/mobile/vitest.config.mts` + `vitest-native`).
- API integration and HTTP E2E stay under `vitest.config.e2e.ts`; use a disposable
  test database. Browser E2E stays on Playwright. Native-device E2E uses Maestro.
- Write new tests with `import { test, expect } from 'vitest'`, or keep existing
  Node assert APIs when migrating; do not add new `node:test` imports.

## Commands

```bash
pnpm install --frozen-lockfile
pnpm test:tooling
pnpm --filter @ovranto/api test
pnpm --filter @ovranto/api test:architecture
pnpm --filter @ovranto/api test:coverage-tools
pnpm --filter @ovranto/api test:contracts
pnpm --filter @ovranto/api-client test
pnpm --filter @ovranto/design-tokens test
pnpm --filter @ovranto/domain test
pnpm --filter @ovranto/athlete test
pnpm --filter @ovranto/website test
pnpm --filter @ovranto/admin test
pnpm --filter @ovranto/trainer test
pnpm --filter @ovranto/i18n test
pnpm --filter @ovranto/mobile test
pnpm test
```

## CI safeguards and cost control

- The protected `Quality / Node 24` aggregator fails closed unless
  `Tooling contracts / Vitest Node 24` and workspace quality pass.
- Root release, rollback, backup, monitoring and CI-selection contracts run
  **once** in the tooling job instead of repeating in multiple API jobs.
  Specialized API jobs still validate shell syntax, infrastructure contracts,
  Docker images, Prometheus rules, migration baselines and database E2E.
- The required tooling job has a bounded 30-minute budget for its sequential
  infrastructure, package-bootstrap, backup/recovery and architecture checks.
  A failed or cancelled job still blocks the protected Quality gate. The
  larger budget does not retry or ignore a failed security check.
- Windows pre-push tests also run on Windows, intentionally: platform-specific
  argument handling deserves its own regression check.
- Turborepo filters restrict workspaces for affected PRs. API unit coverage,
  browser integration, Mobile Metro and device-level checks remain separate
  where their environments or required gates differ.
- GitHub branch protection must continue requiring the stable `Quality / Node 24`, `API e2e / PostgreSQL 17` and
  `Web / Real API and PostgreSQL` result gates, including intentional skips. No job here deploys to prod.

## Full CI test-script inventory

The root tooling test `scripts/ci-test-coverage.test.mjs` discovers every
`apps/*` and `packages/*` workspace declaring a `test` script. It fails if
that workspace no longer has a guaranteed test path in full `main` CI:

- Web, Mobile, Landing, Admin, Trainer, API Client, and Domain: explicit
  `turbo run test --filter=...` selections in the full quality regression.
- API: a separate, required `test:cov` job; API unit tests are not duplicated
  in the quality job.
- i18n: the unconditional catalog and ICU test step.
- Design Tokens: `pnpm build` currently runs its `build: pnpm test` script.
  This coupling is documented here, not recommended for new workspaces.

Changes under `packages/domain/**` currently fail closed to the full CI scope,
so Domain unit tests execute on both those PRs and every push to `main`.
Adding a new workspace `test` script without wiring an appropriate full-CI
test path will now fail the root tooling gate instead of being silently skipped.
This inventory does not imply that manually triggered Maestro or staging E2E
checks run in every PR.

## Static CI scanners (advisory pilot)

The path-scoped [Static CI analysis](../../.github/workflows/static-ci-analysis.yml)
workflow runs on PRs and main pushes touching GitHub configuration or tracked
shell scripts; it also supports manual dispatch. It uses pinned tools:

- `actionlint 1.7.12` checks workflow syntax, expressions, and embedded bash/sh
  through the official container (which includes ShellCheck).
- `ShellCheck` inspects all tracked standalone `*.sh` files.
- `zizmor 1.32.0` scans workflow security in offline mode, without a GitHub
  token or additional repository permissions.

**Pilot limitation:** scanner steps use `continue-on-error: true`. Their
outcomes and warnings appear in the job summary, but a successful job is **not**
evidence of zero findings. Do not make this job required or remove existing CI
contracts until results are reviewed, findings fixed or individually justified,
and a follow-up PR switches the checks to enforcement.

Local equivalent (requires Docker, ShellCheck and uv):

```bash
docker run --rm --network none -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.12 -shellcheck=shellcheck
git ls-files -z -- '*.sh' | xargs -0 -r shellcheck --severity=warning --
uvx "zizmor@1.32.0" --offline --collect=workflows --strict-collection --format=github .
```

## Immutable GitHub Action revisions (incremental rollout)

The Dependency Audit, Staging Live Smoke, Roadmap Milestones, OVRANTO
Visual Review, Mobile Native E2E and Admin Staging Session Smoke workflows
are part of the gradual migration from mutable major-version tags to immutable
GitHub Action commit SHAs. Their `uses` entries retain major-version comments
for readability, but the SHA controls the actual code executed.

- `actions/checkout@v7` is pinned to the reviewed `v7` tag commit.
- `actions/setup-node@v7` is pinned to the reviewed `v7` tag commit.
- `pnpm/action-setup@v6` is pinned to the commit targeted by its annotated
  `v6` tag, **not** the tag object's SHA.
- `actions/cache@v6` and `actions/upload-artifact@v7` are pinned to official
  tag commits for OVRANTO visual-review evidence generation.
- `actions/setup-java@v6` and `reactivecircus/android-emulator-runner@v2`
  are pinned for manual Android Maestro device smoke tests. The emulator
  runner's annotated `v2` tag is resolved to its **target commit**, not the tag object.

The root `scripts/ci-action-pins.test.mjs` test protects all nineteen references,
including visual-review evidence, mobile emulator setup and protected admin
staging smoke actions.
For future upgrades, verify the new commit against the official upstream
tag/release, update the explicit hash and its regression test in the same PR,
then review CI. Do not blindly copy a version label or an unverified hash.

Other workflows still have `zizmor` action-pin findings; this pilot does not
suppress those findings or change their advisory status.

## Checkout credential hardening

Read-only GitHub Actions jobs should use `actions/checkout` with
`persist-credentials: false`, so the short-lived GitHub token is not left in
Git configuration for subsequent build, test or script steps.

The CI, Web Integration E2E, scheduled Dependency Audit, Mobile Native E2E,
OVRANTO Visual Review and manual Staging Live Smoke workflows enforce this
for every checkout. The root tooling contract
`scripts/ci-checkout-credentials.test.mjs` checks each of their checkout steps
and fails if the setting is removed or a new unprotected checkout is added.
Full-history checkout still uses `fetch-depth: 0` for safe PR comparisons.

Do not apply this blindly to a workflow that must perform authenticated Git
writes. Those workflows need an explicit, narrowly scoped credentials strategy.
The zizmor advisory pilot continues to report other workflow findings for
separate review.

## Safety

Keep tests deterministic and use `onTestFinished` for temp-resource cleanup
when using Vitest. Don't remove test assertions just to make a migration pass.
