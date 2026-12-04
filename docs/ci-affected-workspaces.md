# CI: affected workspaces and required checks

This document has moved to [development/ci-affected-workspaces.md](development/ci-affected-workspaces.md). The new location is canonical; this page preserves existing links from issues, PRs and external references.

## Actions history maintenance

New API coverage reports expire after seven days on pull requests and 30 days
on main. Release, staging, rollback and security evidence retain their existing
policies. The Actions maintenance workflow runs daily at 03:23 UTC; manual
dispatch defaults to a dry-run. It targets only coverage reports and cancelled
CI/Web Integration pull-request runs older than seven days on closed,
deleted, same-repository branches. It preserves the default branch, existing
branches, open PRs, non-cancelled runs and runs containing artifacts. Each
execution deletes at most 50 reports and 50 runs. API errors stop the script.
Use the workflow summary/log to review counts; deletion is irreversible.
