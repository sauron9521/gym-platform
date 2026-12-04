// Candidate nftables rules only. Never invokes nft or edits host configuration.
import assert from 'node:assert/strict';

// The bridge identity must be independently resolved from the accepted
// Docker network, not supplied by an untrusted project or interface name.
export function homeFilterCandidate({ caddyUid, networkId }) {
  assert.ok(Number.isSafeInteger(caddyUid) && caddyUid > 0 && caddyUid < 4294967295);
  assert.equal(typeof networkId, 'string');
  assert.match(networkId, /^[a-f0-9]{64}$/);
  const bridge = 'br-' + networkId.slice(0, 12);
  return `table inet ovranto_staging_home {
  chain before_dnat {
    type filter hook output priority -150; policy accept;
    fib daddr type local tcp dport { 3000, 3001, 3002, 3003, 3004 } meta skuid != { 0, ${caddyUid} } counter reject with tcp reset
  }
  chain after_dnat {
    type filter hook output priority 0; policy accept;
    oifname "${bridge}" meta skuid != { 0, ${caddyUid} } counter reject
  }
  chain input_guard {
    type filter hook input priority -10; policy accept;
    iifname != "lo" fib daddr type local tcp dport { 3000, 3001, 3002, 3003, 3004 } counter drop
  }
  chain forwarded {
    type filter hook forward priority -10; policy accept;
    oifname "${bridge}" iifname != "${bridge}" counter drop
  }
}
`;
}
