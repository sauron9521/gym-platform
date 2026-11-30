import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const athleteCss = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const websiteCss = readFileSync(
  new URL('../../website/src/app/globals.css', import.meta.url),
  'utf8',
);
const athletePackage = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

test('Athlete and Website share the approved OVRANTO design tokens', () => {
  for (const css of [athleteCss, websiteCss]) {
    assert.match(css, /@import '@ovranto\/design-tokens\/ovranto.css';/);
    assert.doesNotMatch(css, /@import '@ovranto\/design-tokens\/dark.css';/);
    assert.doesNotMatch(css, /--(?:background|primary|card):\s*oklch\(/);
  }
  assert.equal(athletePackage.dependencies['@ovranto/design-tokens'], 'workspace:*');
});
