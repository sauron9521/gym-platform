# CIO19 — CI optimization acceptance v2 (2026-12-05)

**Decision: PARTIAL ACCEPTANCE — second-cycle implementation merged;
observed improvements, performance target and dedicated-runner
acceptance remain open.**

Reviewed main: `88c34075505d5973ac30c4e0889b7eeb8d2b7c1f`
(PR #1378). Repository: `sauron9521/ovranto`.
This is a read-only evidence reconciliation, not a deployment or
a change to required CI, retention or runner settings. The original
[CIO13 audit](ci-optimization-acceptance-2026-12-05.md) remains immutable.

## Comparison method

Reuse the original eight paired successful main pushes before CIO
and the eight paired transition pushes from CIO13. Collect 16 new
successful runs (eight CI and eight Web Integration, paired by SHA).
The new cohort starts at #1371 and ends at #1377, so it includes the
second-cycle transition rather than eight fully optimized runs.
At acquisition, #1378 main runs 47501604315 (CI) and 47501604292
(Web) were in progress and excluded. All sampled runs are attempt 1,
completed success, repository ID 1455816474, with complete job
inventory and success/skipped results only. The new cohort has zero
skipped jobs and no failed/cancelled runs among these eight paired
pushes. This does not measure overall failure or cancellation rates.

Elapsed time is run start to last successful job completion, excluding
pre-start queue time. Runner time is sum of successful job wall
durations, not billed minutes. P50 is median; P95 is nearest rank,
which is the maximum for eight samples. Paired runner totals are
computed per SHA before taking the median. No controlled causal
claim is made: source changes, cache state, network and runner
contention differ. PR scopes vary; no new PR savings estimate.

## Results

| Metric (seconds)    | Original | CIO13 |  CIO19 |
| ------------------- | -------: | ----: | -----: |
| Main CI elapsed P50 |      342 |   336 |  309.5 |
| Main CI elapsed P95 |      390 |   353 |    381 |
| Main CI runner P50  |   2431.5 |  2460 | 2411.5 |
| Main CI runner P95  |     2574 |  2651 |   2448 |
| Web elapsed P50     |    199.5 |   197 |  185.5 |
| Web elapsed P95     |      215 |   219 |    203 |
| Web runner P50      |    650.5 | 609.5 |    606 |
| Web runner P95      |      689 |   698 |    663 |
| Paired runner P50   |     3080 |  3108 | 3017.5 |

Main CI median is 9.5% below original and 7.9% below CIO13.
Web elapsed median is 7.0% below original. Paired runner median
is 50.29 minutes, versus 51.33 originally and 51.80 at CIO13:
2.0% and 2.9% lower, respectively. Main CI P95 is worse than CIO13.
The original planning targets (roughly 240 seconds main elapsed
and 34 combined runner minutes) are not met. The latest three
paired pushes after Bake have combined runner P50 3015 seconds;
only one includes CIO17. Do not call this steady-state acceptance.

## Direct second-cycle evidence

| Change                                | Before                | After                | Interpretation                                                 |
| ------------------------------------- | --------------------- | -------------------- | -------------------------------------------------------------- |
| CIO14 cache inventory                 | 20 / 10,505,162,652 B | 13 / 5,860,020,358 B | 44.2% smaller; six explicit deletions; net count fell by seven |
| CIO15 API target build steps          | 99 s P50 (n=5)        | 85 s P50 (n=3)       | 14.1% lower observed step time                                 |
| CIO16 sum of 13 install steps per SHA | 126.5 s P50 (n=6)     | 95 s P50 (n=2)       | 24.9% lower; limited post sample                               |
| CIO17 infrastructure job              | 148 s P50 (n=6)       | 120 s (n=1)          | Initial successful main observation                            |
| CIO17 staging job                     | 77.5 s P50 (n=6)      | 43 s (n=1)           | Initial successful main observation                            |
| CIO17 recovery job                    | 110 s P50 (n=6)       | 77 s (n=1)           | Initial successful main observation                            |
| CIO18 desktop benchmark               | 40.177 s cold         | 24.956 s warm        | Local diagnostic only; no paired Actions evidence              |

Bake comparison uses the five pre-Bake pushes in the new cohort
(99, 74, 99, 117, 126 seconds) and the three subsequent pushes
(86, 85, 84 seconds). Scoped-install comparison sums all 13 selected
job install steps per commit, across both workflows, before taking
the median: before 113, 128, 125, 134, 123, 128 seconds; after
99 and 91 seconds. CIO17 baseline is the six-run sample documented
in the [CI guide](../development/ci-affected-workspaces.md).
Neither sum represents critical-path savings; jobs run in parallel.
All 18 infrastructure fixture commands remain present, and the
first full main run with dependency-free jobs succeeded.

## Remaining critical path

| Job                      | New cohort P50 (s) |
| ------------------------ | -----------------: |
| API Docker               |                293 |
| API E2E shard 2          |                217 |
| Quality workspaces       |              196.5 |
| API E2E shard 1          |              177.5 |
| Web real API shard 2     |                145 |
| Web real API shard 1     |              143.5 |
| Web real API shard 3     |                143 |
| Infrastructure contracts |                142 |
| Mobile Windows Metro     |                132 |
| Recovery contracts       |              107.5 |

API Docker remains the longest median job. Quality workspaces
regressed from the CIO13 median of 125 seconds to 196.5 seconds;
source scope and cache hit rates must be separated before assigning
a cause. API E2E shard 2 is now slower than shard 1; remeasure
per-spec times before changing the assignment again.

The new phase instrumentation yields ten records in each of three
successful hosted API Docker jobs (145608115866, 145611098729,
145613626251). Median elapsed milliseconds:

| Full-stack phase                         | P50 (ms) |
| ---------------------------------------- | -------: |
| Validate Compose                         |       92 |
| Build four frontend images and retag API |    82657 |
| Dependency readiness                     |    11768 |
| Migration                                |     1901 |
| Application readiness                    |    12227 |
| Application and mail probes              |     2512 |
| Edge probes                              |    30184 |
| Replica probes                           |    19348 |
| Recovery probes                          |     3166 |
| Cleanup                                  |     1542 |

This confirms actual instrumentation and identifies frontend builds
as the largest rehearsal phase. The edge and replica checks are
meaningful runtime validation, not removable idle work. Four
standalone frontend Docker jobs also build images independently.
Evaluate verified same-source image reuse or BuildKit cache sharing
without weakening isolation, introducing registry writes on PRs,
or increasing artifact transfer overhead. Do not skip existing probes.

## Storage and safety snapshot

At acquisition, the cache API returned 13 entries and 5,860,020,358
bytes: six legacy snapshots (4,006,247,774 bytes), four v2 snapshots
(315,966,397 bytes), three pnpm stores (1,537,806,187 bytes).
One legacy PR cache belongs to #1364, now merged; its new closed-PR
idle window is not yet satisfied at preview. Five legacy main
snapshots remain within the 24-hour grace. Current cache-only
maintenance dry-run returned zero candidates and zero bytes.
No deletion by this audit. The artifact count was 2676, up from
2661 at CIO13; retention impact is not established by that count.

29 active workflow registrations match 28 tracked workflow files
plus Dependabot. No obsolete registration identified. Maintenance,
performance report, scheduled compatibility and runner benchmark
each report zero runs. The older self-hosted pilot succeeded on
2026-12-02 (run 46942723041, source
`fce57d4c70b5180c23e346e74d8f6b056470ad6f`), not acceptance of
the current benchmark. The dedicated runner is currently offline;
`OVRANTO_CI_RUNNER` remains `github-hosted`.

Main ruleset retains strict required checks, integration ID 15368:
`Quality / Node 24`, `API e2e / PostgreSQL 17`,
`Web / Real API and PostgreSQL`. No settings or permissions were
changed. Release eligibility continues to require both exact-SHA
main push workflows; scheduled/benchmark results are not substitutes.
No live release or staging deployment was performed.

## Acceptance register

| Stage         | Implementation    | Runtime acceptance                                       |
| ------------- | ----------------- | -------------------------------------------------------- |
| CIO14 / #1374 | Merged            | Six explicit deletions verified; daily execution pending |
| CIO15 / #1375 | Merged            | Three hosted Bake/rehearsal runs successful              |
| CIO16 / #1376 | Merged            | Two successful scoped-install main pairs                 |
| CIO17 / #1377 | Merged            | First successful main with all fixtures                  |
| CIO18 / #1378 | Merged            | Desktop pair passed; dedicated runner offline            |
| CIO19         | Evidence recorded | Eight fully optimized pairs and targets pending          |

## Next actions (proposed; not implementation authorization)

1. Gather eight paired successful main pushes after #1378, with
   failures/cancellations and queue time tracked separately. Reassess
   the targets against a stable cohort before another optimization cycle.
2. Review frontend Docker reuse and Quality workspace cache diagnostics;
   measure real transfer cost and preserve same-SHA build identity,
   all Docker smoke tests and full-stack runtime checks.
3. Reassess API shard balance using new per-spec logs, not aggregate
   wall time alone.
4. Observe daily cache maintenance and scheduled diagnostics. Recheck
   legacy candidates after their grace period; preserve live caches.
5. Run three paired hosted/dedicated benchmarks when the isolated
   runner is online. Do not enable the global self-hosted switch
   or remote cache from desktop-only evidence.

No third-cycle restructuring, full-main/nightly split, runner switch,
or release policy change is approved by this audit.

## Reproduction: new paired main cohort

Each row pairs complete successful main push workflow attempts by SHA.
The original and CIO13 cohorts are enumerated in the original audit.
Retrieve run metadata and attempt-specific jobs via
`actions/runs/{id}` and
`actions/runs/{id}/attempts/1/jobs?per_page=100`.

| SHA prefix / PR  |      CI run | CI elapsed / runner (s) |     Web run | Web elapsed / runner (s) |
| ---------------- | ----------: | ----------------------: | ----------: | -----------------------: |
| e74499e6 / #1377 | 47500618499 |              299 / 2415 | 47500618497 |                196 / 605 |
| 8bae6b06 / #1376 | 47499815679 |              308 / 2436 | 47499815743 |                167 / 578 |
| 470518bd / #1375 | 47498844586 |              302 / 2408 | 47498844507 |                193 / 607 |
| 3d45feeb / #1374 | 47497887366 |              312 / 2448 | 47497887403 |                186 / 626 |
| 7d71e719 / #1364 | 47496998937 |              282 / 2444 | 47496998911 |                184 / 622 |
| d3f88279 / #1372 | 47496526669 |              311 / 2371 | 47496526680 |                203 / 663 |
| 65f97d40 / #1373 | 47495848471 |              347 / 2391 | 47495848474 |                185 / 593 |
| f803b779 / #1371 | 47495185143 |              381 / 2365 | 47495185112 |                168 / 585 |
