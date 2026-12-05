import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';
import { cacheCandidates } from './actions-cache-maintenance.mjs';

const now = Date.parse('2026-12-05T12:00:00Z');
const repoId = 1455816474;
const old = '2026-11-20T00:00:00Z';
const recent = '2026-12-05T08:00:00Z';
const graph = 'a'.repeat(64);
const legacy = 'Linux-node24-build-' + graph + '-' + 'b'.repeat(40);
const main = 'refs/heads/main';
const cache = (id, key = legacy, ref = main, accessed = old, created = old) => ({
  id,
  key,
  ref,
  size_in_bytes: 100,
  created_at: created,
  last_accessed_at: accessed,
});
const v2 = (kind, date, hash = graph) =>
  'Linux-X64-v24.22.3-build-v2-' + kind + '-' + hash + '-' + date;
const pr = (number, state = 'closed', headId = repoId) => ({
  number,
  state,
  closed_at: old,
  head: { ref: 'feature-' + number, repo: { id: headId } },
  base: { repo: { id: repoId } },
});
const select = (caches, pullRequests = new Map()) =>
  cacheCandidates(caches, { now, pullRequests, repoId }).map((c) => [c.id, c.reason]);

test('legacy main cleanup requires a recent matching v2 pair and idle time', () => {
  const legacyMain = cache(1);
  const turbo = cache(2, v2('turbo', '2026-12-05'), main, recent, recent);
  const next = cache(3, v2('next', '2026-12-05'), main, recent, recent);
  assert.deepEqual(select([legacyMain, turbo]), []);
  assert.deepEqual(select([legacyMain, turbo, { ...next, key: v2('next', '2026-12-04') }]), []);
  assert.deepEqual(
    select([legacyMain, turbo, { ...next, key: v2('next', '2026-12-05', 'c'.repeat(64)) }]),
    [],
  );
  assert.deepEqual(select([legacyMain, turbo, next, cache(4, legacy, main, recent)]), [
    [1, 'retired-main-build'],
  ]);
  assert.deepEqual(
    select([legacyMain, { ...turbo, last_accessed_at: old, created_at: old }, next]),
    [],
  );
});

test('only closed same-repository PR merge refs are candidates', () => {
  const prs = new Map([
    [1, pr(1)],
    [2, pr(2, 'open')],
    [3, pr(3, 'closed', 99)],
    [4, { ...pr(4), closed_at: '2026-12-05T11:30:00Z' }],
  ]);
  assert.deepEqual(
    select(
      [
        cache(1, legacy, 'refs/pull/1/merge'),
        cache(2, legacy, 'refs/pull/2/merge'),
        cache(3, legacy, 'refs/pull/3/merge'),
        cache(4, legacy, 'refs/pull/4/merge'),
        cache(5, legacy, 'refs/pull/1/head'),
        cache(6, legacy, 'refs/heads/feature-1'),
        cache(7, 'node-cache-Linux-x64-pnpm-test', 'refs/pull/1/merge'),
        cache(8, legacy + '-extra', 'refs/pull/1/merge'),
        cache(9, legacy, 'refs/pull/1/merge', '2026-12-05T11:30:00Z'),
        cache(10, legacy, 'refs/pull/5/merge'),
        { ...cache(11, legacy, 'refs/pull/1/merge'), last_accessed_at: 'invalid' },
      ],
      prs,
    ),
    [[1, 'closed-pr-build']],
  );
});

test('v2 retains two newest per exact graph and kind and preserves recently accessed older snapshots', () => {
  const list = [
    cache(1, v2('turbo', '2026-11-20')),
    cache(2, v2('turbo', '2026-11-21'), main, recent, '2026-11-21T00:00:00Z'),
    cache(3, v2('turbo', '2026-11-22'), main, old.replace('20', '22'), old.replace('20', '22')),
    cache(4, v2('turbo', '2026-12-05'), main, recent, recent),
    cache(5, v2('next', '2026-11-20')),
    cache(6, v2('turbo', '2026-11-20', 'c'.repeat(64))),
    cache(7, v2('turbo', '2026-11-20'), 'refs/pull/1/merge'),
  ];
  assert.deepEqual(select(list), [[1, 'redundant-v2-build']]);
});

test('maintenance retains explicit dry-run default and bounded isolated cache cleanup', () => {
  const workflow = parse(
    readFileSync(new URL('../.github/workflows/actions-maintenance.yml', import.meta.url), 'utf8'),
  );
  assert.equal(workflow.on.workflow_dispatch.inputs.apply.default, false);
  assert.deepEqual(workflow.permissions, {
    actions: 'write',
    contents: 'read',
    'pull-requests': 'read',
  });
  assert.equal(
    workflow.jobs.cleanup.if,
    'github.ref_name == github.event.repository.default_branch',
  );
  const step = workflow.jobs.cleanup.steps.find(
    (s) => s.name === 'Retire obsolete build caches or preview',
  );
  assert.match(step.run, /node scripts\/actions-cache-maintenance\.mjs --apply/);
  assert.match(step.run, /else\s+node scripts\/actions-cache-maintenance\.mjs\s+fi/);
});

test('v3 Turbo snapshots retain two newest per graph and preserve recently used or unknown keys', () => {
  const v3 = (source, graphKey = graph) =>
    'Linux-X64-v24.22.3-build-v3-turbo-' + graphKey + '-' + source.repeat(64);
  const list = [
    cache(1, v3('1')),
    cache(2, v3('2'), main, recent, old),
    cache(3, v3('3'), main, recent, recent),
    cache(4, v3('4'), main, recent, recent),
    cache(5, v3('5', 'c'.repeat(64))),
    cache(6, v3('6'), 'refs/pull/1/merge'),
    cache(7, v3('7') + '-extra'),
  ];
  assert.deepEqual(select(list), [[1, 'redundant-v3-turbo']]);
});

test('recent v3 Turbo and same graph v2 Next allow legacy main retirement', () => {
  const turbo = cache(
    2,
    'Linux-X64-v24.22.3-build-v3-turbo-' + graph + '-' + 'd'.repeat(64),
    main,
    recent,
    recent,
  );
  const next = cache(3, v2('next', '2026-12-05'), main, recent, recent);
  assert.deepEqual(select([cache(1), turbo, next]), [[1, 'retired-main-build']]);
  assert.deepEqual(
    select([cache(1), turbo, { ...next, key: v2('next', '2026-12-05', 'c'.repeat(64)) }]),
    [],
  );
});
