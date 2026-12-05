# CIO25 — final CI optimization acceptance (2026-12-05)

**Decision: implementation cycle complete; partial performance acceptance.**
Retain GitHub-hosted CI. The original performance targets remain unmet.
Reviewed main: `7ac857a0339e81c9c6e0e2c339a02b2c20640d6b`.
The notebook is reserved for test/Staging, not GitHub Actions.
See [CIO24 owner decision](ci-runner-runtime-acceptance-2026-12-05.md).

## Method and sample

Use the original, CIO13 and CIO19 published baselines and 20 newly
collected successful workflow runs. Pair CI and Web Integration on
exact main push SHA. All ten new pairs are attempt 1, successful,
with complete job inventories. Five transition pairs precede runner
retirement; five follow #1386 (including its merge). This is an
observational comparison across changing source, runner and cache
conditions, not a controlled benchmark or billed-minute estimate.
Elapsed = run start to final successful job completion; runner time =
sum of successful job wall durations. P50 = median; nearest-rank P95
is the maximum for these sample sizes. Paired runner totals are
calculated per SHA before taking the median.

| CI run      | Web run     | CI elapsed (s) | CI runner (s) | Web elapsed (s) | Web runner (s) |
| ----------- | ----------- | -------------: | ------------: | --------------: | -------------: |
| 47504540892 | 47504540898 |            294 |          2157 |             195 |            609 |
| 47505861047 | 47505861109 |            305 |          2178 |             204 |            639 |
| 47506758939 | 47506758871 |            300 |          1967 |             171 |            599 |
| 47507762459 | 47507762409 |            312 |          1912 |             205 |            617 |
| 47512062585 | 47512062515 |            302 |          1980 |             166 |            570 |
| 47512560948 | 47512560963 |            344 |          1901 |             161 |            565 |
| 47513516219 | 47513516195 |            344 |          2006 |             221 |            677 |
| 47518052283 | 47518052365 |            319 |          1984 |             164 |            562 |
| 47524616577 | 47524616555 |            317 |          1939 |             183 |            572 |
| 47525646867 | 47525646778 |            316 |          2058 |             196 |            636 |

The in-progress #1391 push pair (47528961742/47528961654) was
excluded at collection. The #1384 CI run 47510579079 failed on
fixture notification-inbox E2E accessibility color contrast (including
the mark-all-read button); the required Quality gate correctly failed.
Its Web Integration counterpart succeeded. Subsequent successful
runs do not independently establish the root cause or permanent
resolution of this accessibility failure. Preserve the failure evidence;
do not waive the check. No overall success-rate or PR savings claim.

## Performance reconciliation

| Metric (s)          | Original | CIO13 |  CIO19 | CIO25 all ten | CIO25 post-retirement |
| ------------------- | -------: | ----: | -----: | ------------: | --------------------: |
| Main CI elapsed P50 |      342 |   336 |  309.5 |           314 |                   319 |
| Main CI elapsed P95 |      390 |   353 |    381 |           344 |                   344 |
| Main CI runner P50  |   2431.5 |  2460 | 2411.5 |          1982 |                  1984 |
| Main CI runner P95  |     2574 |  2651 |   2448 |          2178 |                  2058 |
| Web elapsed P50     |    199.5 |   197 |  185.5 |           189 |                   183 |
| Web elapsed P95     |      215 |   219 |    203 |           221 |                   221 |
| Web runner P50      |    650.5 | 609.5 |    606 |           604 |                   572 |
| Web runner P95      |      689 |   698 |    663 |           677 |                   677 |
| Paired runner P50   |     3080 |  3108 | 3017.5 |          2558 |                  2546 |

Post-retirement combined runner P50 is 42.43 minutes: 17.3% below
the original 51.33 minutes and 15.6% below CIO19. Main CI elapsed
is 6.7% below original but above CIO19. Web elapsed is 8.3% below
original. The original targets (240 seconds and 34 runner minutes)
remain unmet. Four standalone frontend Docker jobs skip in all ten
full runs, with required shared-image rehearsal retained. The
three early Windows Metro jobs had median 113 seconds and Windows
pre-push median 108 seconds; seven Linux Metro jobs had median
42 seconds. The Windows jobs are no longer scheduled.

### Remaining critical path

| Job                      | Post-retirement P50 (s) |
| ------------------------ | ----------------------: |
| API Docker               |                     305 |
| API E2E shard 2          |                     226 |
| Quality workspaces       |                     224 |
| API E2E shard 1          |                     192 |
| Web real API shard 1     |                     163 |
| Website browser E2E      |                     158 |
| Infrastructure contracts |                     114 |

CIO22's modeled E2E balance has not consistently materialized:
the five post-retirement test-step medians are 107 s (shard 1)
and 184 s (shard 2); job medians are 192 and 226 s.
The source suite evolved in the sample. Reassess measured per-file
costs and environmental/ordering variance before any further split.
No reduced test coverage or extra shard is approved.

## Turbo and storage

Five complete post-retirement Quality logs show prior same-graph
Turbo restores, exact Next restores and successful diagnostics:

| CI run      | Cacheable hits / 21 | Misses | Test bypasses | Cache bytes | Build (s) |
| ----------- | ------------------: | -----: | ------------: | ----------: | --------: |
| 47512560948 |                  18 |      3 |             8 |    73229528 |     9.523 |
| 47513516219 |                   8 |     13 |             8 |    85848332 |    82.588 |
| 47518052283 |                   9 |     12 |             8 |    98465621 |   114.056 |
| 47524616577 |                   9 |     12 |             8 |   111082995 |   117.794 |
| 47525646867 |                   9 |     12 |             8 |   123700301 |    92.909 |

All five diagnostics requested snapshot saves. The inventory confirms
nine v3 snapshots; this is evidence of actual snapshot refresh, not
a claim that source changes no longer invalidate dependent tasks.
Cache growth and API-dependent build cost remain watch points.

| Cache class                       | Count |      Bytes |
| --------------------------------- | ----: | ---------: |
| Legacy SHA build                  |     5 | 3316535958 |
| v2 Turbo                          |     2 |   40887400 |
| v2 Next                           |     2 |  275078997 |
| v3 Turbo                          |     9 |  656888996 |
| pnpm (2 Linux, 1 retired Windows) |     3 | 1537806187 |
| Total                             |    21 | 5827197538 |

All 21 caches are main-ref entries at collection. Total bytes are
44.5% below the CIO14 pre-cleanup inventory (10,505,162,652 B),
and nearly unchanged versus CIO19 (5,860,020,358 B). Do not remove
legacy or Windows stores blindly; retire exact obsolete keys under
the approved lifecycle after checking active usage and retention.
There are 2651 artifacts. The first scheduled maintenance run
[47518748333](https://github.com/sauron9521/ovranto/actions/runs/47518748333)
succeeded, deleting one cache (689,711,816 B), 50 artifacts
(37,201,929 B) and 38 historical cancelled runs. Report and scheduled
compatibility workflows had no completed runs at collection.

## Governance and disposition

Repository inventory: 27 tracked workflow files, 28 registered
workflows including Dependabot; no obsolete tracked-path registration.
Zero registered self-hosted runners and no repository routing variable.
All three strict protected checks remain unchanged (integration
15368): Quality / Node 24, API e2e / PostgreSQL 17,
Web / Real API and PostgreSQL. Exact-SHA release evidence remains
mandatory. No settings, workflows, caches, releases or deployment
state were modified during this audit.

| Stage    | Disposition                                                |
| -------- | ---------------------------------------------------------- |
| CIO01–19 | Implemented; earlier acceptance reports retain limitations |
| CIO20    | Actual full hosted frontend reuse verified                 |
| CIO21    | Actual v3 diagnostics and snapshots verified               |
| CIO22    | Implemented; runtime balance target not established        |
| CIO23    | Linux Metro observed; Windows jobs retired                 |
| CIO24    | Benchmark recorded; notebook runner retired by owner       |
| CIO25    | Evidence recorded; performance target partially accepted   |

Close the current optimization implementation cycle after review,
not the unmet performance target. Continue observing existing scheduled
reports, maintenance and compatibility checks. Prioritize product
delivery and test/Staging preparation; revisit CI only for measured
regression or a separately approved bottleneck investigation.
No new optimization, staging deployment or production approval
is implied by this report.
