import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

import {
  ApiE2eSequencer,
  estimateApiE2eFileMs,
  firstShardOverheadMs,
} from '../apps/api/test/support/e2e-sequencer.ts';

const root = fileURLToPath(new URL('../apps/api/', import.meta.url));
const specs = readdirSync(join(root, 'test'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.e2e-spec.ts'))
  .map((entry) => ({ moduleId: join(entry.parentPath, entry.name) }));

function selectShard(files, index) {
  return new ApiE2eSequencer({ config: { root, shard: { index, count: 2 } } }).shard(files);
}

test('the two API E2E shards deterministically cover each discovered spec once', async () => {
  assert.ok(specs.length > 2);
  const first = await selectShard(specs, 1);
  const second = await selectShard(specs, 2);
  assert.ok(first.length > 0 && second.length > 0);
  assert.deepEqual(
    [...first, ...second].map((file) => file.moduleId).sort(),
    specs.map((file) => file.moduleId).sort(),
  );
  assert.deepEqual(await selectShard(specs.toReversed(), 1), first);
  assert.deepEqual(await selectShard(specs.toReversed(), 2), second);
});

test('two new or filtered specs each get a shard despite the fixed CI overhead', async () => {
  const unknowns = ['new-a', 'new-b'].map((name) => ({
    moduleId: join(root, 'test', name + '.e2e-spec.ts'),
  }));
  const first = await selectShard(unknowns, 1);
  const second = await selectShard(unknowns, 2);
  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.deepEqual(new Set([...first, ...second]), new Set(unknowns));
});

test('the refreshed duration model accounts for shard-1 preflight and balances the full inventory', async () => {
  const estimate = (files) =>
    files.reduce(
      (total, file) =>
        total + estimateApiE2eFileMs(relative(root, file.moduleId).split(sep).join('/')),
      0,
    );
  const first = await selectShard(specs, 1);
  const second = await selectShard(specs, 2);
  const firstLoad = firstShardOverheadMs + estimate(first);
  const secondLoad = estimate(second);
  assert.ok(firstLoad > 0 && secondLoad > 0);
  assert.equal(estimateApiE2eFileMs('test/unknown.e2e-spec.ts'), 2600);
  // Greedy assignment leaves the full suite within one default-cost file.
  assert.ok(
    Math.abs(firstLoad - secondLoad) <= 2600,
    'Unbalanced modeled loads: ' + firstLoad + ' / ' + secondLoad,
  );
});
