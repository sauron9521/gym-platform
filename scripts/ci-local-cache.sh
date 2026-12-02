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
    cache="$RUNNER_TOOL_CACHE/ovranto-build-cache-$suffix"
    mkdir -p "$cache"
    paths=(.turbo/cache apps/athlete/.next/cache apps/website/.next/cache apps/admin/.next/cache apps/trainer/.next/cache)
    for path in "${paths[@]}"; do
      workspace_path="$GITHUB_WORKSPACE/$path"
      cache_path="$cache/$path"
      # Do not follow a symlink out of either trusted cache directory.
      [[ "$(realpath -m -- "$workspace_path")" == "$(realpath -- "$GITHUB_WORKSPACE")/$path" ]]
      [[ "$(realpath -m -- "$cache_path")" == "$(realpath -- "$cache")/$path" ]]
      if [[ "$1" == restore-build ]]; then
        src="$cache_path"
        dst="$workspace_path"
      else
        src="$workspace_path"
        dst="$cache_path"
      fi
      if [[ -d "$src" ]]; then
        mkdir -p "$dst"
        rsync -a --delete --safe-links --no-owner --no-group -- "$src/" "$dst/"
        echo "Local $1: $path"
      fi
    done
    ;;
  *) echo "Usage: $0 pnpm|restore-build|save-build" >&2; exit 2 ;;
esac
