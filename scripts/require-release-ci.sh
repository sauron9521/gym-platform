#!/usr/bin/env bash
# Exact source evidence for manual release/publish jobs. No write operations.
set -euo pipefail
[[ "$#" == 1 ]]
source_sha="$1"
[[ "$source_sha" =~ ^[a-f0-9]{40}$ ]]
[[ "${GITHUB_REF:-}" == refs/heads/main ]]
[[ "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
: "${GITHUB_REPOSITORY:?}" "${RUNNER_TEMP:?}"
gh api "repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs?head_sha=$source_sha&branch=main&event=push&per_page=100" > "$RUNNER_TEMP/main-ci.json"
gh api "repos/$GITHUB_REPOSITORY/actions/workflows/web-integration.yml/runs?head_sha=$source_sha&branch=main&event=push&per_page=100" > "$RUNNER_TEMP/main-web-ci.json"
node scripts/release-ci-gate.mjs "$RUNNER_TEMP/main-ci.json" "$GITHUB_REPOSITORY" "$source_sha" --manual-release "$RUNNER_TEMP/main-web-ci.json"
