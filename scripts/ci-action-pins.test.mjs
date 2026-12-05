import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const pinnedActions = new Map([
  ['actions/checkout', '3d3c42e5aac5ba805825da76410c181273ba90b1'],
  ['actions/setup-node', '949feb2413d6458794dcd2491c4babbbce0c15c1'],
  ['actions/setup-java', 'd1374f8ac74474200d16ef8ecee22c7ae7a51880'],
  ['reactivecircus/android-emulator-runner', 'a421e43855164a8197daf9d8d40fe71c6996bb0d'],
  ['pnpm/action-setup', '73e46992e05b19abd31f2f3c20e0e7370d762115'],
  ['actions/cache', '55cc8345863c7cc4c66a329aec7e433d2d1c52a9'],
  ['actions/upload-artifact', 'cf430e030ddbb5b0abf93d22962f4752f3646cd9'],
]);

const workflowInventory = [
  ['ci-performance-report.yml', 2],
  ['ci-runner-benchmark.yml', 3],
  ['dependency-audit.yml', 3],
  ['staging-live-smoke.yml', 2],
  ['roadmap-milestones.yml', 2],
  ['ovranto-visual-review.yml', 5],
  ['mobile-native-e2e.yml', 4],
  ['admin-staging-session-smoke.yml', 3],
];

test('pilot workflows pin every external action to a reviewed immutable commit', () => {
  for (const [filename, expectedCount] of workflowInventory) {
    const workflow = readFileSync(
      new URL('../.github/workflows/' + filename, import.meta.url),
      'utf8',
    );
    const references = [...workflow.matchAll(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/gm)];
    assert.equal(references.length, expectedCount, filename + ': action inventory changed');

    for (const match of references) {
      const [action, revision] = match[1].split('@');
      assert.match(revision ?? '', /^[0-9a-f]{40}$/, filename + ': unpinned action ' + action);
      assert.equal(revision, pinnedActions.get(action), filename + ': unreviewed action ' + action);
    }
  }
});

test('workspace composite pins its external actions to reviewed commits', () => {
  const source = readFileSync(
    new URL('../.github/actions/setup-workspace/action.yml', import.meta.url),
    'utf8',
  );
  const references = [...source.matchAll(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/gm)];
  assert.equal(references.length, 2);
  for (const match of references) {
    const [action, revision] = match[1].split('@');
    assert.equal(revision, pinnedActions.get(action));
  }
});
