# CIO13 — CI optimization acceptance (2026-12-05)

**Decision: PARTIAL ACCEPTANCE — implementation recorded, performance target not met.**

Reviewed main: `f803b77915b12bac7d0f1fb59d907d0573edfd8c`
(PR #1371). Repository: `sauron9521/ovranto`.
All optimization PRs #1356, #1359, #1363, #1365–#1371 are present in
main history. This is a read-only audit of actual GitHub Actions metadata,
not a new release, rollout or permission change.

## Method and comparability

64 completed successful workflow runs: eight samples per workflow, event
and phase. Before main uses the eight consecutive successful pushes
preceding #1356. Before PR uses eight selected contemporaneous successful
application/infrastructure PRs; after PR uses eight optimization PRs.
After main uses eight consecutive successful pushes from #1359 through
#1370. The reviewed #1371 main CI was still in progress when measured;
its Web Integration had succeeded. Thus after is a mixed transition
cohort, not eight steady-state runs of the final implementation.
No failed, cancelled or pending runs are counted in these distributions.

Each run was retrieved by ID and its recorded attempt-specific jobs page
was complete (total_count matched jobs length), with repository identity
1455816474 and only success/skipped job results. Elapsed seconds =
run_started_at to last successful job completion; runner seconds =
sum of successful job wall durations, not billable GitHub minutes or
CPU seconds. Skipped jobs are excluded. P50 is the ordinary median;
P95 uses nearest rank (maximum for eight samples). Main CI and Web
Integration samples have matching head SHAs. PRs are not a controlled
A/B comparison: median active CI jobs increased from 14.5 to 29 and
total skipped CI jobs changed from 80 to 12. Cross-cutting workflow
changes deliberately select full CI. No savings claim is made for PRs.

## Actual timing results

| Workflow / event | Before P50 / P95 (s) | After P50 / P95 (s) | P50 elapsed change | Before runner P50 (s) | After runner P50 (s) | Runner change |
| ---------------- | -------------------: | ------------------: | -----------------: | --------------------: | -------------------: | ------------: |
| CI / main        |            342 / 390 |           336 / 353 |              -1.8% |                2431.5 |                 2460 |         +1.2% |
| WEB / main       |          199.5 / 215 |           197 / 219 |              -1.3% |                 650.5 |                609.5 |         -6.3% |
| CI / pr          |          230.5 / 368 |         311.5 / 338 |             +35.1% |                 959.5 |               2469.5 |       +157.4% |
| WEB / pr         |          205.5 / 232 |         196.5 / 223 |              -4.4% |                 677.5 |                624.5 |         -7.8% |

Per-commit paired main total runner time (median of CI + Web sums) is
3080 s (51.33 min) before and 3108 s (51.80 min) after: **+0.9%**.
Main CI elapsed P50 improves from 342 to 336 s (−1.8%), with P95
390 to 353 s (−9.5%). Web Integration runner P50 falls from 650.5
to 609.5 s (−6.3%). No demonstrated aggregate runner saving. Initial
planning targets of roughly 4 min main and 34 combined runner minutes
remain unmet. The latest four main pushes after the shard rebalance
show CI 330.5 s / 2460 runner seconds and Web 199 s / 620 runner seconds
(P50); the smaller cohort is not a steady-state acceptance sample.

| Selected main job    | Before P50 (s) | After P50 (s) | Interpretation                                            |
| -------------------- | -------------: | ------------: | --------------------------------------------------------- |
| Tooling contracts    |          309.5 |          87.5 | Split; not an equivalent standalone workload              |
| Quality workspaces   |          208.5 |           125 | Faster in observed sample                                 |
| API Docker           |            294 |           306 | Still the longest median job; no demonstrated improvement |
| API E2E shard 1      |          235.5 |         241.5 | Mixed cohort; no demonstrated improvement                 |
| API E2E shard 2      |          221.5 |           222 | Essentially flat                                          |
| Web real-API shard 3 |            171 |         167.5 | Slight improvement                                        |

The three new infrastructure jobs run in parallel and retain their
checks; full main median active CI jobs increased from 26 to 29.
Do not sum the medians of separate jobs as if they were one run.

## Cache and artifact snapshot

At audit, GitHub cache inventory returned 20 caches totaling 10,505,162,652 bytes
(9.78 GiB). Inventory: 13 legacy aggregate build snapshots
(8,651,390,068 bytes), four v2 snapshots (315,966,397 bytes),
three pnpm stores (1,537,806,187 bytes). Legacy cache inventory
and usage can change between API calls; the usage endpoint initially
reported 19 caches, while the list endpoint confirmed 20 entries
with the same aggregate bytes. V2 snapshots are
all main-only; two dates (2026-12-04 and 2026-12-05) each contain a
Turbo and a Next snapshot for the same graph and Node 24.22.3.
The daily pair sizes are 153,463,008 and 162,503,389 bytes, compared
with a typical legacy aggregate snapshot around 670 MB. This is a
storage-size comparison, not a build-time or billable-minute result.

No legacy caches are deleted by this audit. They account for most
remaining cache usage; retire them in a separate reviewed operation
after confirming v2 coverage and active PR needs. The artifact API
reported 2661 entries; counts alone do not establish retention savings.
The maintenance workflow, scheduled compatibility and performance
report have not yet produced scheduled acceptance evidence.

## Safety and acceptance register

| Stage                   | Evidence / status                                      | Remaining acceptance                                                        |
| ----------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------- |
| Actions cleanup / #1356 | Merged; retention bounded                              | Confirm scheduled maintenance effect                                        |
| CIO01 / #1359           | Performance reporter merged; 64 runs measured          | Stable-cohort reporting                                                     |
| CIO02–04 / #1363        | Merged; root tooling separated; all gates retained     | Compare matching fixture and application PR scopes                          |
| CIO05 / #1365           | Hosted v2 snapshots observed, main-only                | Legacy cleanup and restore/save cost                                        |
| CIO06 / #1366           | Same-job image reuse merged                            | API Docker remains bottleneck; benchmark build steps                        |
| CIO07 / #1367           | Rebalanced E2E merged                                  | Compare recent spec durations after stable cohort                           |
| CIO08 / #1368           | Shared setup merged; hosted CI green                   | Self-hosted runtime acceptance                                              |
| CIO09 / #1369           | Release gate helper and read-only staging reuse merged | Authorized signed staging rehearsal; cutover guard unchanged                |
| CIO10 / #1359           | Both exact-source main push workflows required         | No live release authorized by audit                                         |
| CIO11 / #1370           | Main SHA and manual run concurrency separated          | Scheduled diagnostics acceptance; rapid-merge evidence                      |
| CIO12 / #1371           | Bounded local cache merged; PR CI green                | Dedicated runner offline; actual v2 runtime/A-B and external cache deferred |
| CIO13                   | Partial acceptance; evidence recorded                  | Performance target, steady-state cohort, cleanup and runtime acceptance     |

Main ruleset API confirms strict required checks:
`Quality / Node 24`, `API e2e / PostgreSQL 17`,
`Web / Real API and PostgreSQL` (integration ID 15368).
The repository variable `OVRANTO_CI_RUNNER` remains `github-hosted`;
runner `ovranto-ci-01` is offline. No runner or repository setting
has been changed. 28 workflow registrations are active, including
Dependabot; no obsolete registration identified in the current inventory.
Release/publish still requires the exact main push SHA for both workflows.
No scheduled result can substitute for release eligibility.

## Prioritized follow-up

1. Measure eight successful paired main runs after #1371 and matched
   application/fixture PR categories, retaining failed/cancelled counts
   separately. Reuse the existing performance reporter and run IDs.
2. Audit API Docker and full-stack rehearsal timings, including layer
   reuse and container startup. Optimize measured critical path before
   considering a broader main/nightly split.
3. Review legacy cache removal and maintenance results. Retain v2 and
   dependency stores; do not delete live PR caches indiscriminately.
4. Re-run the dedicated self-hosted pilot when available and measure
   hosted vs local on the same commit and cold/warm conditions. No
   external cache activation or repository-wide switch until approved.
5. Verify scheduled Redis/report workflows and authorized staging
   acceptance separately. Keep release gates and existing NO-GO intact.

## Reproduction: exact run samples

The table records each group in acquisition order (run ID: elapsed
seconds / successful-job seconds). Every listed run was attempt 1.
Query `actions/runs/{id}` and
`actions/runs/{id}/attempts/1/jobs?per_page=100` via the GitHub API.

### before main ci

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47429476124](https://github.com/sauron9521/ovranto/actions/runs/47429476124) |         325 |       2574 |            0 |
| [47428086764](https://github.com/sauron9521/ovranto/actions/runs/47428086764) |         332 |       2420 |            0 |
| [47426543976](https://github.com/sauron9521/ovranto/actions/runs/47426543976) |         337 |       2400 |            0 |
| [47425207066](https://github.com/sauron9521/ovranto/actions/runs/47425207066) |         347 |       2522 |            0 |
| [47423996300](https://github.com/sauron9521/ovranto/actions/runs/47423996300) |         390 |       2507 |            0 |
| [47422483153](https://github.com/sauron9521/ovranto/actions/runs/47422483153) |         384 |       2230 |            0 |
| [47421837973](https://github.com/sauron9521/ovranto/actions/runs/47421837973) |         285 |       2287 |            0 |
| [47420163794](https://github.com/sauron9521/ovranto/actions/runs/47420163794) |         365 |       2443 |            0 |

### before main web

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47429476183](https://github.com/sauron9521/ovranto/actions/runs/47429476183) |         193 |        659 |            0 |
| [47428086798](https://github.com/sauron9521/ovranto/actions/runs/47428086798) |         215 |        651 |            0 |
| [47426543988](https://github.com/sauron9521/ovranto/actions/runs/47426543988) |         206 |        689 |            0 |
| [47425207071](https://github.com/sauron9521/ovranto/actions/runs/47425207071) |         209 |        661 |            0 |
| [47423996380](https://github.com/sauron9521/ovranto/actions/runs/47423996380) |         195 |        643 |            0 |
| [47422483131](https://github.com/sauron9521/ovranto/actions/runs/47422483131) |         191 |        615 |            0 |
| [47421838009](https://github.com/sauron9521/ovranto/actions/runs/47421838009) |         196 |        650 |            0 |
| [47420163693](https://github.com/sauron9521/ovranto/actions/runs/47420163693) |         203 |        615 |            0 |

### after main ci

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47494397416](https://github.com/sauron9521/ovranto/actions/runs/47494397416) |         335 |       2424 |            0 |
| [47493705061](https://github.com/sauron9521/ovranto/actions/runs/47493705061) |         326 |       2467 |            0 |
| [47492575823](https://github.com/sauron9521/ovranto/actions/runs/47492575823) |         304 |       2453 |            0 |
| [47438832977](https://github.com/sauron9521/ovranto/actions/runs/47438832977) |         353 |       2651 |            0 |
| [47437477305](https://github.com/sauron9521/ovranto/actions/runs/47437477305) |         338 |       2341 |            0 |
| [47436252505](https://github.com/sauron9521/ovranto/actions/runs/47436252505) |         332 |       2549 |            0 |
| [47434916666](https://github.com/sauron9521/ovranto/actions/runs/47434916666) |         346 |       2487 |            0 |
| [47433498223](https://github.com/sauron9521/ovranto/actions/runs/47433498223) |         337 |       2420 |            0 |

### after main web

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47494397285](https://github.com/sauron9521/ovranto/actions/runs/47494397285) |         190 |        604 |            0 |
| [47493705036](https://github.com/sauron9521/ovranto/actions/runs/47493705036) |         219 |        698 |            0 |
| [47492575922](https://github.com/sauron9521/ovranto/actions/runs/47492575922) |         208 |        631 |            0 |
| [47438833112](https://github.com/sauron9521/ovranto/actions/runs/47438833112) |         179 |        609 |            0 |
| [47437477308](https://github.com/sauron9521/ovranto/actions/runs/47437477308) |         194 |        609 |            0 |
| [47436252506](https://github.com/sauron9521/ovranto/actions/runs/47436252506) |         175 |        602 |            0 |
| [47434916670](https://github.com/sauron9521/ovranto/actions/runs/47434916670) |         205 |        645 |            0 |
| [47433501549](https://github.com/sauron9521/ovranto/actions/runs/47433501549) |         200 |        610 |            0 |

### before pr ci

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47428472396](https://github.com/sauron9521/ovranto/actions/runs/47428472396) |         326 |       1708 |            4 |
| [47427409466](https://github.com/sauron9521/ovranto/actions/runs/47427409466) |         215 |        914 |           12 |
| [47425785338](https://github.com/sauron9521/ovranto/actions/runs/47425785338) |         185 |        447 |           17 |
| [47424526617](https://github.com/sauron9521/ovranto/actions/runs/47424526617) |         225 |        812 |           15 |
| [47423230338](https://github.com/sauron9521/ovranto/actions/runs/47423230338) |         273 |       1703 |            4 |
| [47422155907](https://github.com/sauron9521/ovranto/actions/runs/47422155907) |         101 |        164 |           18 |
| [47420776026](https://github.com/sauron9521/ovranto/actions/runs/47420776026) |         368 |       2374 |            1 |
| [47419106420](https://github.com/sauron9521/ovranto/actions/runs/47419106420) |         236 |       1005 |            9 |

### before pr web

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47428472375](https://github.com/sauron9521/ovranto/actions/runs/47428472375) |         221 |        681 |            0 |
| [47427409506](https://github.com/sauron9521/ovranto/actions/runs/47427409506) |         192 |        628 |            0 |
| [47425785269](https://github.com/sauron9521/ovranto/actions/runs/47425785269) |          20 |         16 |            1 |
| [47424526852](https://github.com/sauron9521/ovranto/actions/runs/47424526852) |         232 |        727 |            0 |
| [47423230341](https://github.com/sauron9521/ovranto/actions/runs/47423230341) |         199 |        684 |            0 |
| [47422155685](https://github.com/sauron9521/ovranto/actions/runs/47422155685) |          15 |         10 |            1 |
| [47420775907](https://github.com/sauron9521/ovranto/actions/runs/47420775907) |         217 |        674 |            0 |
| [47419106445](https://github.com/sauron9521/ovranto/actions/runs/47419106445) |         212 |        702 |            0 |

### after pr ci

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47494698574](https://github.com/sauron9521/ovranto/actions/runs/47494698574) |         309 |       2473 |            0 |
| [47493939723](https://github.com/sauron9521/ovranto/actions/runs/47493939723) |         314 |       2442 |            0 |
| [47493227850](https://github.com/sauron9521/ovranto/actions/runs/47493227850) |         322 |       2349 |            1 |
| [47439672549](https://github.com/sauron9521/ovranto/actions/runs/47439672549) |         272 |       2466 |            0 |
| [47438000247](https://github.com/sauron9521/ovranto/actions/runs/47438000247) |         195 |       1251 |           11 |
| [47436629026](https://github.com/sauron9521/ovranto/actions/runs/47436629026) |         318 |       2591 |            0 |
| [47435400622](https://github.com/sauron9521/ovranto/actions/runs/47435400622) |         293 |       2587 |            0 |
| [47433958497](https://github.com/sauron9521/ovranto/actions/runs/47433958497) |         338 |       2520 |            0 |

### after pr web

| Run ID                                                                        | Elapsed (s) | Runner (s) | Skipped jobs |
| ----------------------------------------------------------------------------- | ----------: | ---------: | -----------: |
| [47494698387](https://github.com/sauron9521/ovranto/actions/runs/47494698387) |         187 |        612 |            0 |
| [47493939555](https://github.com/sauron9521/ovranto/actions/runs/47493939555) |         167 |        579 |            0 |
| [47493227787](https://github.com/sauron9521/ovranto/actions/runs/47493227787) |         209 |        660 |            0 |
| [47439672509](https://github.com/sauron9521/ovranto/actions/runs/47439672509) |         195 |        648 |            0 |
| [47438000112](https://github.com/sauron9521/ovranto/actions/runs/47438000112) |         198 |        618 |            0 |
| [47436628950](https://github.com/sauron9521/ovranto/actions/runs/47436628950) |         223 |        655 |            0 |
| [47435400511](https://github.com/sauron9521/ovranto/actions/runs/47435400511) |         169 |        574 |            0 |
| [47433958676](https://github.com/sauron9521/ovranto/actions/runs/47433958676) |         200 |        631 |            0 |
