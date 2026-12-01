import assert from 'node:assert/strict';
import { test } from 'vitest';
import { homeFilterCandidate } from './staging-home-filter.mjs';
test('scopes local bypass rules to reserved ports and independently identified bridge', () => {
  const result = homeFilterCandidate({ caddyUid: 997, networkId: 'a'.repeat(64) });
  assert.match(result, /hook output priority -150; policy accept;/);
  assert.match(
    result,
    /fib daddr type local tcp dport \{ 3000, 3001, 3002, 3003, 3004 \} meta skuid != \{ 0, 997 \}/,
  );
  assert.match(result, /oifname "br-aaaaaaaaaaaa" meta skuid != \{ 0, 997 \}/);
  assert.match(result, /oifname "br-aaaaaaaaaaaa" iifname != "br-aaaaaaaaaaaa" counter drop/);
  assert.ok(!result.includes('flush ruleset'));
  assert.ok(!result.includes('docker0'));
  assert.ok(!result.includes('5432'));
});
test('rejects invalid identities and injection', () => {
  for (const caddyUid of [0, -1, '997', 1.5, 4294967295])
    assert.throws(() => homeFilterCandidate({ caddyUid, networkId: 'a'.repeat(64) }));
  for (const networkId of ['docker0', 'a'.repeat(12), '"; flush ruleset;', 'A'.repeat(64)])
    assert.throws(() => homeFilterCandidate({ caddyUid: 997, networkId }));
});
