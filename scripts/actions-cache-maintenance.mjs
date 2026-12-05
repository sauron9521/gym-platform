import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { assertRepository, canonicalRepository } from './repository-identity.mjs';

const hour = 3600000;
const day = 24 * hour;
const legacyKey = /^Linux-node24-build-[a-f0-9]{64}-[a-f0-9]{40}$/;
const v2Key =
  /^(Linux-X64-v24\.[0-9]+\.[0-9]+-build-v2)-(turbo|next)-([a-f0-9]{64})-(\d{4}-\d{2}-\d{2})$/;
const v3Key = /^(Linux-X64-v24\.[0-9]+\.[0-9]+-build-v3-turbo-[a-f0-9]{64})-[a-f0-9]{64}$/;
const pullRef = /^refs\/pull\/([1-9][0-9]*)\/merge$/;
const mainRef = 'refs/heads/main';

function valid(cache, now) {
  const created = Date.parse(cache?.created_at);
  const accessed = Date.parse(cache?.last_accessed_at);
  return (
    typeof cache?.key === 'string' &&
    typeof cache.ref === 'string' &&
    Number.isSafeInteger(cache.id) &&
    cache.id > 0 &&
    Number.isSafeInteger(cache.size_in_bytes) &&
    cache.size_in_bytes >= 0 &&
    Number.isFinite(created) &&
    Number.isFinite(accessed) &&
    created <= accessed &&
    accessed <= now
  );
}

export function cacheCandidates(caches, { now, pullRequests, repoId }) {
  const known = caches.filter((c) => valid(c, now));
  const idle = (c, age) => Date.parse(c.last_accessed_at) <= now - age;
  const groups = new Map();
  for (const c of known) {
    const match = c.ref === mainRef && v2Key.exec(c.key);
    if (!match) continue;
    const identity = match[1] + '-' + match[3];
    if (!groups.has(identity)) groups.set(identity, { turbo: [], next: [] });
    groups.get(identity)[match[2]].push(c);
  }
  const recentV2Pair = [...groups.values()].some(({ turbo, next }) =>
    turbo.some(
      (t) =>
        !idle(t, 2 * day) &&
        next.some((n) => !idle(n, 2 * day) && t.key.slice(-10) === n.key.slice(-10)),
    ),
  );
  const selected = [];
  const sourceGroups = new Map();
  for (const c of known) {
    const match = c.ref === mainRef && v3Key.exec(c.key);
    if (!match) continue;
    if (!sourceGroups.has(match[1])) sourceGroups.set(match[1], []);
    sourceGroups.get(match[1]).push(c);
  }
  const recentPair =
    recentV2Pair ||
    [...sourceGroups.entries()].some(([key, list]) => {
      const identity = key.replace('-build-v3-turbo-', '-build-v2-');
      return (
        list.some((c) => !idle(c, 2 * day)) &&
        (groups.get(identity)?.next ?? []).some((c) => !idle(c, 2 * day))
      );
    });
  for (const c of known) {
    if (!legacyKey.test(c.key)) continue;
    if (c.ref === mainRef && recentPair && idle(c, day)) {
      selected.push({ ...c, reason: 'retired-main-build', branch: 'main' });
    }
    const match = pullRef.exec(c.ref);
    if (!match || !idle(c, hour)) continue;
    const pr = pullRequests.get(Number(match[1]));
    if (
      pr?.number === Number(match[1]) &&
      pr.state === 'closed' &&
      pr.head?.repo?.id === repoId &&
      pr.base?.repo?.id === repoId &&
      typeof pr.head.ref === 'string' &&
      pr.head.ref !== 'main' &&
      Date.parse(pr.closed_at) <= now - hour
    ) {
      selected.push({ ...c, reason: 'closed-pr-build', branch: pr.head.ref, pr: pr.number });
    }
  }
  // Keep the newest two snapshots per exact graph / Node / kind. Older
  // snapshots need seven days of inactivity; do not expire other graphs
  // or dependency stores on the basis of a different graph's evidence.
  for (const group of groups.values()) {
    for (const list of [group.turbo, group.next]) {
      list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
      for (const c of list.slice(2)) {
        if (idle(c, 7 * day)) selected.push({ ...c, reason: 'redundant-v2-build', branch: 'main' });
      }
    }
  }
  // V3 is source-scoped, not daily. Keep two newest per graph and Node,
  // and require 24 hours of inactivity before removing older entries.
  for (const list of sourceGroups.values()) {
    list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
    for (const c of list.slice(2)) {
      if (idle(c, day)) selected.push({ ...c, reason: 'redundant-v3-turbo', branch: 'main' });
    }
  }
  return selected.sort(
    (a, b) => Date.parse(a.last_accessed_at) - Date.parse(b.last_accessed_at) || a.id - b.id,
  );
}

function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  assert.equal(repo, canonicalRepository, 'Cache maintenance is scoped to OVRANTO');
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  assert.ok(args.every((a) => a === '--apply' || /^--limit=[0-9]+$/.test(a)));
  const limit = Number(args.find((a) => a.startsWith('--limit='))?.split('=')[1] ?? 10);
  assert.ok(Number.isInteger(limit) && limit >= 1 && limit <= 20);
  const api = (endpoint, extra = []) =>
    execFileSync('gh', ['api', 'repos/' + repo + (endpoint ? '/' + endpoint : ''), ...extra], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      timeout: 30000,
    });
  const get = (endpoint) => JSON.parse(api(endpoint));
  const metadata = get('');
  assertRepository(metadata, repo);
  assert.equal(metadata.default_branch, 'main');
  function inventory() {
    const pages = JSON.parse(api('actions/caches?per_page=100', ['--paginate', '--slurp']));
    assert.ok(Array.isArray(pages) && pages.length > 0);
    const caches = pages.flatMap((p) => {
      assert.ok(Array.isArray(p.actions_caches));
      return p.actions_caches;
    });
    assert.ok(
      pages.every((p) => p.total_count === caches.length),
      'Incomplete or changing cache inventory',
    );
    assert.equal(new Set(caches.map((c) => c.id)).size, caches.length);
    return caches;
  }
  function select(caches, onlyPr = null) {
    const pullRequests = new Map();
    for (const c of caches) {
      const match = legacyKey.test(c.key) && pullRef.exec(c.ref);
      if (!match) continue;
      const number = Number(match[1]);
      assert.ok(Number.isSafeInteger(number));
      if ((onlyPr === null || number === onlyPr) && !pullRequests.has(number))
        pullRequests.set(number, get('pulls/' + number));
    }
    return cacheCandidates(caches, { now: Date.now(), pullRequests, repoId: metadata.id });
  }
  function activeCi(branch) {
    for (const status of ['queued', 'in_progress', 'waiting', 'pending', 'requested']) {
      const data = get(
        'actions/workflows/416593012/runs?per_page=1&branch=' +
          encodeURIComponent(branch) +
          '&status=' +
          status,
      );
      assert.ok(Number.isSafeInteger(data.total_count) && data.total_count >= 0);
      if (data.total_count > 0) return true;
    }
    return false;
  }
  const selected = select(inventory());
  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry-run',
        limit,
        candidates: selected.map(({ id, ref, key, size_in_bytes, reason }) => ({
          id,
          ref,
          key,
          size_in_bytes,
          reason,
        })),
        candidateBytes: selected.reduce((n, c) => n + c.size_in_bytes, 0),
      },
      null,
      2,
    ),
  );
  let deletedCaches = 0;
  let freedCacheBytes = 0;
  if (apply) {
    // Re-read exact cache identity, PR state, replacement evidence and idle
    // time before each deletion. Concurrent changes fail closed.
    for (const candidate of selected.slice(0, limit)) {
      const current = select(inventory(), candidate.pr ?? 0).find(
        (c) =>
          c.id === candidate.id &&
          c.ref === candidate.ref &&
          c.key === candidate.key &&
          c.reason === candidate.reason &&
          c.last_accessed_at === candidate.last_accessed_at &&
          c.created_at === candidate.created_at &&
          c.size_in_bytes === candidate.size_in_bytes,
      );
      if (!current || activeCi(current.branch)) continue;
      api('actions/caches/' + current.id, ['--method', 'DELETE']);
      deletedCaches++;
      freedCacheBytes += current.size_in_bytes;
      console.log('Deleted cache ' + current.id + ' (' + current.reason + ')');
    }
  }
  console.log(JSON.stringify({ deletedCaches, freedCacheBytes }, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
