# GitHub Milestones — OVRANTO

The canonical map is [master roadmap #353](https://github.com/sauron9521/ovranto/issues/353).
The 2026-12-05 backlog reconciliation established thirteen milestones, with matching
`phase:M01`–`phase:M13` labels. Existing GitHub milestone IDs and titles are preserved.

| Code | Milestone                          | Scope                                                                      |
| ---- | ---------------------------------- | -------------------------------------------------------------------------- |
| M01  | Identity & Admin Security          | RBAC, sessions, admin API and audit                                        |
| M02  | OVRANTO Brand & Cross-product UX   | Design, branding and accessibility                                         |
| M03  | Platform Core & Shared Packages    | E7/E9/E14/E16, architecture, performance, i18n and CI                      |
| M04  | Athlete Product Features           | Records, templates and calendars                                           |
| M05  | Trainer Product & Program Builder  | E6/E10/E15, Trainer product                                                |
| M06  | Mobile Reliability & Offline Sync  | Native UX and safe offline sync                                            |
| M07  | Beta Quality & Release Evidence    | Staging, device E2E, recovery and independent release gates                |
| M08  | AI-ready Data & Contracts (Later)  | Optional A0 readiness, no model calls                                      |
| M09  | Notifications & Engagement         | Unified outbox, inbox, preferences and delivery                            |
| M10  | Monetization & Billing             | Commercial plans, payments, trials and analytics after free Beta           |
| M11  | Business Governance & Operations   | Staff, support, approvals and operational readiness                        |
| M12  | Internationalization & Marketplace | International sales, Clubs and Marketplace; deferred                       |
| M13  | Scale & Advanced Infrastructure    | Conditional shared storage, connection budgets and multi-instance evidence |

Milestone membership is a backlog classification, not implementation or release
authorization. M10 and M12 are not free-Beta prerequisites; M13 depends on measured
need, and M08 is not an AI launch gate. M11 includes minimum Beta support/safety
separately from commercial and team handover. Release tooling in M07 and
optional features in M09 retain their own applicability decisions.

## Manual sync

1. Review and **manually merge** the PR that updates the workflow.
2. In GitHub **Actions → Roadmap milestones / manual sync → Run workflow**, select
   **main**, **mode = preview** (the default), and inspect the planned milestone counts.
3. Only when writes are required, run again with **mode = apply**,
   **confirmation = APPLY_MILESTONES** and the same AI-readiness option.
4. Verify **Issues → Milestones** and individual assignments. Re-running reuses
   matching milestones and skips correctly assigned open issues.

By default the sync manages twelve milestones (M01–M07 and M09–M13).
Set **include_ai_readiness = true** to also manage existing M08 or create it if
missing. Leaving it off does not delete M08 or remove any assignments.
E18 #358 and the global roadmap issues #317/#353/#380/#588 stay unassigned.
The script creates missing managed milestones without due dates and assigns
open task/epic issues using their existing phase labels; it does not create or
rewrite labels, move already-assigned issues, or reconcile closed issues.
Resolve conflicting phase labels or assignments manually before applying.

The workflow only runs on manual dispatch from **main**, with explicit confirmation
for writes and trusted repository identity checks. The repository-scoped Actions
token needs **issues: write**. It does **not** close Issues, merge PRs, publish,
deploy, or update live services. Duplicate or closed managed milestones, conflicting
or unsupported numeric phase labels and inconsistent managed assignments fail the
plan before any changes. A partial write failure can be recovered by rerunning it.
The action verifies managed open issue assignments after applying.

## Optional GitHub Project

Creating a user-level GitHub **Projects v2** board is not guaranteed by the limited
repository Actions token; this workflow deliberately does not try. Suggested project
name: **OVRANTO Delivery**, with Status values **Backlog / Ready / In Progress /
In Review / Blocked / Done**, plus views filtered by phase, priority and area labels.
Do not treat labels as proof of implementation progress; the appropriate tests and
manual QA still determine completion.

## Development

Run `pnpm test:tooling scripts/roadmap-milestones.test.mjs`.
GitHub PR CI does not invoke the milestone writer and cannot create milestones
on behalf of a PR.
