import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'vitest';
import { parse } from 'yaml';
import { classifyChangedPaths } from './ci-select.mjs';

const workflows = new URL('../.github/workflows/', import.meta.url);
const ci = parse(readFileSync(new URL('ci.yml', workflows), 'utf8'));

test('regular workflows have no Windows runner and required Linux Metro remains isolated', () => {
  for (const file of readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
    const source = readFileSync(new URL(file, workflows), 'utf8');
    assert.doesNotMatch(source, /runs-on:\s*[^\n]*windows-/i, file);
  }
  assert.equal(ci.jobs['prepush-windows'], undefined);
  assert.equal(ci.jobs['mobile-ios-dev-windows'], undefined);
  const metro = ci.jobs['mobile-ios-dev-linux'];
  assert.equal(metro['runs-on'], 'ubuntu-latest');
  assert.equal(metro.if, "needs.changes.outputs.mobile == 'true'");
  assert.equal(metro['timeout-minutes'], 15);
  assert.ok(metro.steps.some((step) => step.run === 'node apps/mobile/scripts/smoke-ios-dev.mjs'));
  assert.ok(metro.steps.every((step) => !step['continue-on-error']));
  assert.ok(ci.jobs.quality.needs.includes('mobile-ios-dev-linux'));
  assert.ok(ci.jobs.quality.needs.includes('tooling-contracts'));
  assert.ok(ci.jobs['tooling-contracts'].steps.some((step) => step.run === 'pnpm test:tooling'));
  assert.equal(ci.jobs.quality.name, 'Quality / Node 24');
  assert.equal(ci.jobs['api-e2e'].name, 'API e2e / PostgreSQL 17');
});

test('retiring Windows routing preserves mobile selection and full regression', () => {
  for (const [paths, mobile] of [
    [['apps/mobile/src/app/index.tsx'], true],
    [['packages/api-client/src/generated/schema.d.ts'], true],
    [['pnpm-lock.yaml'], true],
    [['docs/README.md'], false],
    [['apps/website/src/app/page.tsx'], false],
  ]) {
    const result = classifyChangedPaths(paths);
    assert.equal(result.mobile, mobile, paths.join(', '));
    assert.equal('windowsPrepush' in result, false);
  }
  assert.equal(classifyChangedPaths([], { forceFull: true }).mobile, true);
});
