import assert from 'node:assert/strict';
import { test } from 'vitest';
import { homeFilterCandidate } from './staging-home-filter.mjs';
test('limits Caddy to five static app IPs and TCP 3000, rejects other host access and cross-bridge traffic', () => {
  const result = homeFilterCandidate({ caddyUid: 997, networkId: 'a'.repeat(64) });
  assert.match(result, /hook output priority 0; policy accept;/);
  assert.match(
    result,
    /meta skuid 997 ip daddr 172\.30\.240\.0\/24 oifname != "br-aaaaaaaaaaaa" counter reject/,
  );
  assert.match(result, /oifname "br-aaaaaaaaaaaa" meta skuid 0 counter accept/);
  assert.match(
    result,
    /meta skuid 997 ip daddr \{ 172\.30\.240\.10, 172\.30\.240\.11, 172\.30\.240\.12, 172\.30\.240\.13, 172\.30\.240\.14 \} tcp dport 3000 counter accept/,
  );
  assert.match(result, /oifname "br-aaaaaaaaaaaa" counter reject/);
  assert.match(
    result,
    /iifname "br-aaaaaaaaaaaa" ct state != \{ established, related \} counter drop/,
  );
  assert.match(result, /oifname "br-aaaaaaaaaaaa" iifname != "br-aaaaaaaaaaaa" counter drop/);
  assert.match(result, /iifname "br-aaaaaaaaaaaa" oifname != "br-aaaaaaaaaaaa" counter drop/);
  assert.doesNotMatch(result, /flush|docker0|5432|6379/);
});
test('rejects invalid identities and injection', () => {
  for (const caddyUid of [0, -1, '997', 1.5, 4294967295])
    assert.throws(() => homeFilterCandidate({ caddyUid, networkId: 'a'.repeat(64) }));
  for (const networkId of ['docker0', 'a'.repeat(12), '"; flush ruleset;', 'A'.repeat(64)])
    assert.throws(() => homeFilterCandidate({ caddyUid: 997, networkId }));
});
