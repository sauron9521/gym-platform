# CI runner runtime acceptance (CIO24)

Date: 2026-12-05 UTC. Source: `6bae5e6b4d0324569d3745c96f2edcfdd1c53627` (CIO23).

## Scope and evidence

The isolated notebook QEMU/KVM guest `ovranto-ci-01` came online
automatically after host startup. SSH using its existing pinned host
identity confirmed six vCPUs, approximately 8 GiB RAM, non-root
CI user, Docker 29.1.3 and 15–17 GiB free guest storage.
GitHub reported the dedicated runner online with its existing
Linux/X64/ovranto-ci labels. After the benchmark, a disposable
network-disabled Alpine 3.21 container exited successfully using
the existing local image; no shared containers or volumes were changed.

The existing CIO18 manual benchmark was dispatched three times.
All six final successful jobs passed their source/isolation checks
and emitted complete CI_RUNNER_BENCHMARK records with the same
source SHA, Node 24.22.3 and pnpm 12.18.0.

| Run                                                                           | Attempt |   Hosted job | Self-hosted job |
| ----------------------------------------------------------------------------- | ------: | -----------: | --------------: |
| [47508069917](https://github.com/sauron9521/ovranto/actions/runs/47508069917) |       2 | 145639899038 |    145639897381 |
| [47509503731](https://github.com/sauron9521/ovranto/actions/runs/47509503731) |       1 | 145641319278 |    145641318998 |
| [47509908208](https://github.com/sauron9521/ovranto/actions/runs/47509908208) |       1 | 145642576511 |    145642576308 |

The first run's original hosted job 145636796536 succeeded; original
self-hosted job 145636796703 failed. The owner reported an electricity
and internet outage. The latest successful hosted record retains the
original 10:11–10:12 UTC execution interval, while the successful
self-hosted retry ran at 10:22–10:25 UTC. This is a mixed-attempt,
noncontemporaneous pair, not an independent second hosted observation.
The two later pairs succeeded on their first attempts. Exclude the
failed job from timing medians but preserve it as availability evidence.
No code failure is established by the interrupted attempt.

## Workload results

Each round is a fresh source extract with a cold or reused isolated
pnpm store. Totals are the sum of six measured phases in seconds,
not full job durations or billed minutes.

| Run                   | Hosted cold | Self-hosted cold | Hosted warm | Self-hosted warm |
| --------------------- | ----------: | ---------------: | ----------: | ---------------: |
| 47508069917           |      34.667 |           96.814 |      26.854 |           52.187 |
| 47509503731           |      41.841 |           93.341 |      31.932 |           46.473 |
| 47509908208           |      41.526 |           91.404 |      30.235 |           45.309 |
| Three-observation P50 |      41.526 |           93.341 |      30.235 |           46.473 |
| Clean two-pair P50    |     41.6835 |          92.3725 |     31.0835 |           45.891 |

The notebook guest used an Intel Core i5-12450H and six logical CPUs
in each run. Hosted runners had four logical CPUs and approximately
16 GiB RAM; the first used Intel Xeon 6975P-C and the other two
AMD EPYC 9V74. Available RAM and disk differed substantially.
Median notebook workload time is 2.25x hosted cold and 1.54x hosted
warm. The direction persists when excluding the interrupted pair
(2.22x cold and 1.48x warm).

Per-phase medians over the three successful observations:

| Phase             | Hosted cold (ms) | Notebook cold (ms) | Hosted warm (ms) | Notebook warm (ms) |
| ----------------- | ---------------: | -----------------: | ---------------: | -----------------: |
| Install           |            11367 |              45943 |             1736 |               1580 |
| Prisma generate   |             1637 |               2758 |             1370 |               2339 |
| API build         |             7973 |              12479 |             7560 |              11884 |
| API E2E typecheck |            11023 |              18218 |            10756 |              17748 |
| Athlete typecheck |             5880 |              10166 |             5754 |               9149 |
| Trainer typecheck |             3082 |               4611 |             3059 |               5238 |

Medians by phase need not sum to the median total. Cold store
download and install are the largest notebook bottleneck.
Persistent stores materially reduce that cost; warm install alone
is comparable or faster on the notebook. Compute-heavy phases
remain slower. The benchmark does not control registry/network
latency, host CPU scheduling, thermal conditions or OS cache.

## Acceptance and operating recommendation

- **PASS:** current dedicated VM/runner connectivity, exact-source
  benchmark execution and disposable Docker smoke.
- **PASS with limitation:** three successful timing samples per
  environment, but only two contemporaneous first-attempt pairs.
  Sufficient directional evidence to retain the existing default;
  require more clean pairs before a close or contrary performance
  decision.
- **NO-GO:** switch the regular CI default to this notebook.
  Keep `OVRANTO_CI_RUNNER=github-hosted`, verified unchanged.
  Retain the self-hosted runner for explicit trusted-main pilots
  and optional isolated workloads; no automatic fallback is
  introduced.
- **Not accepted:** full self-hosted CI concurrency, production
  readiness, continuous availability or a billing comparison.
  The single-runner VM would serialize jobs that hosted CI can
  execute concurrently. The interrupted run demonstrates why
  availability is a separate acceptance dimension.

No runner labels, repository variables, branch protection, cache
retention, release gates or production services were changed.
The final runner was online and idle, and guest storage had
approximately 17 GiB available. Further capacity testing on the
desktop or a dedicated server should use the same workload and
separate full-CI acceptance, not extrapolation from CPU counts.

CIO25 should reconcile actual hosted CI performance after CIO20–23,
including the removed Windows work, Turbo snapshot behavior and
measured E2E balance. This report is not a release authorization.

## Subsequent owner decision

The owner rejected the notebook as a CI runner after reviewing these
measurements. The notebook is reserved for testing and Staging, not
regular or optional GitHub Actions execution. The original acceptance
above remains a historical measurement record; the optional pilot
recommendation is superseded by the
[notebook retirement policy](../development/ci-affected-workspaces.md#notebook-ci-retirement-and-staging-role-cio24-owner-decision).
The CI-only runner registration and autostart were retired; historical
run evidence and the stopped VM disk were preserved.
