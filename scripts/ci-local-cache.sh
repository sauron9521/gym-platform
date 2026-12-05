#!/usr/bin/env bash
# Persistent cache for the dedicated, trusted OVRANTO self-hosted runner.
set -euo pipefail
: "${RUNNER_TOOL_CACHE:?RUNNER_TOOL_CACHE is required}"
: "${GITHUB_WORKSPACE:?GITHUB_WORKSPACE is required}"
[[ -d "$RUNNER_TOOL_CACHE" && -d "$GITHUB_WORKSPACE" ]]
# Host and root-based job containers use different ownership and cache stores.
suffix="$(uname -m)-$(id -u)"
case "${1:-}" in
  pnpm)
    : "${GITHUB_ENV:?GITHUB_ENV is required}"
    store="$RUNNER_TOOL_CACHE/ovranto-pnpm-store-$suffix"
    npm_cache="$RUNNER_TOOL_CACHE/ovranto-npm-cache-$suffix"
    mkdir -p "$store" "$npm_cache"
    printf 'PNPM_CONFIG_STORE_DIR=%s\nNPM_CONFIG_CACHE=%s\n' "$store" "$npm_cache" >> "$GITHUB_ENV"
    echo "Persistent pnpm store: $store"
    ;;
  restore-build|save-build)
    # One bounded slot per approved path; no accumulating per-commit caches.
    # Callers pass the same graph identity used by hosted cache snapshots.
    : "${CI_BUILD_CACHE_GRAPH:?CI_BUILD_CACHE_GRAPH is required}"
    : "${CI_BUILD_CACHE_NODE:?CI_BUILD_CACHE_NODE is required}"
    : "${CI_BUILD_CACHE_NEXT:?CI_BUILD_CACHE_NEXT is required}"
    [[ "$CI_BUILD_CACHE_GRAPH" =~ ^[a-f0-9]{64}$ ]]
    [[ "$CI_BUILD_CACHE_NODE" =~ ^v24\.[0-9]+\.[0-9]+$ ]]
    [[ "$CI_BUILD_CACHE_NEXT" == true || "$CI_BUILD_CACHE_NEXT" == false ]]
    if [[ "$1" == save-build ]]; then
      [[ "${GITHUB_EVENT_NAME:-}" == push && "${GITHUB_REF:-}" == refs/heads/main ]]
    fi
    cache="$RUNNER_TOOL_CACHE/ovranto-build-cache-v2-$suffix"
    [[ "$(realpath -m -- "$cache")" == "$(realpath -- "$RUNNER_TOOL_CACHE")/ovranto-build-cache-v2-$suffix" ]]
    mkdir -p "$cache"
    # Serialize access across runner processes sharing this tool-cache.
    [[ ! -L "$cache/.lock" ]]
    exec 9>"$cache/.lock"
    flock -w 15 9 || { echo "Local build cache busy; skipping optional cache operation"; exit 0; }
    identity="$CI_BUILD_CACHE_NODE:$CI_BUILD_CACHE_GRAPH"
    paths=(.turbo/cache)
    if [[ "$CI_BUILD_CACHE_NEXT" == true ]]; then
      paths+=(apps/athlete/.next/cache apps/website/.next/cache apps/admin/.next/cache apps/trainer/.next/cache)
    fi
    for path in "${paths[@]}"; do
      workspace_path="$GITHUB_WORKSPACE/$path"
      cache_path="$cache/$path"
      marker="$cache_path.identity"
      [[ "$(realpath -m -- "$workspace_path")" == "$(realpath -- "$GITHUB_WORKSPACE")/$path" ]]
      [[ "$(realpath -m -- "$cache_path")" == "$(realpath -- "$cache")/$path" ]]
      [[ ! -L "$marker" ]]
      if [[ "$1" == restore-build ]]; then
        if [[ ! -f "$marker" || ! -d "$cache_path" ]] || [[ "$(cat "$marker")" != "$identity" ]]; then
          echo "Local restore-build: $path (cold or incompatible graph)"
          continue
        fi
        src="$cache_path"
        dst="$workspace_path"
      else
        src="$workspace_path"
        dst="$cache_path"
      fi
      [[ -d "$src" ]] || continue
      # Limit each slot to 1 GiB of apparent file size and retain at least
      # 5 GiB free on the destination filesystem. Conservative full-copy
      # estimate also covers rsync temporary files.
      bytes="$(du -sb -- "$src" | cut -f1)"
      mkdir -p "$dst"
      available="$(df -PB1 -- "$dst" | awk 'NR==2 {print $4}')"
      if (( bytes > 1073741824 || available < bytes + 5368709120 )); then
        echo "Local $1: $path (size/free-space guard; skipped)"
        continue
      fi
      if [[ "$1" == save-build ]]; then
        # Invalidate evidence before changing bytes; interrupted saves stay cold.
        rm -f -- "$marker"
      fi
      started=$SECONDS
      rsync -a --delete --safe-links --no-owner --no-group -- "$src/" "$dst/"
      if [[ "$1" == save-build ]]; then
        printf '%s\n' "$identity" > "$marker"
      fi
      echo "Local $1: $path ($bytes bytes, $((SECONDS - started)) seconds)"
    done
    ;;
  *) echo "Usage: $0 pnpm|restore-build|save-build" >&2; exit 2 ;;
esac
