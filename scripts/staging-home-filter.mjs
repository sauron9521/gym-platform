// Candidate nftables rules only. Never invokes nft or edits host configuration.
import assert from 'node:assert/strict';
import { homeAppAddresses, homeAppPort, homeSubnet } from './staging-home-addresses.mjs';

// The bridge identity must be independently resolved from the accepted
// Docker network, not supplied by an untrusted project or interface name.
export function homeFilterCandidate({ caddyUid, networkId }) {
  assert.ok(Number.isSafeInteger(caddyUid) && caddyUid > 0 && caddyUid < 4294967295);
  assert.equal(typeof networkId, 'string');
  assert.match(networkId, /^[a-f0-9]{64}$/);
  const bridge = 'br-' + networkId.slice(0, 12);
  return `table inet ovranto_staging_home {
  chain output_guard {
    type filter hook output priority 0; policy accept;
    meta skuid ${caddyUid} ip daddr ${homeSubnet} oifname != "${bridge}" counter reject
    oifname "${bridge}" meta skuid 0 counter accept
    oifname "${bridge}" meta skuid ${caddyUid} ip daddr { ${Object.values(homeAppAddresses).join(', ')} } tcp dport ${homeAppPort} counter accept
    oifname "${bridge}" counter reject
  }
  chain input_guard {
    type filter hook input priority -10; policy accept;
    iifname "${bridge}" ct state != { established, related } counter drop
  }
  chain forwarded {
    type filter hook forward priority -10; policy accept;
    oifname "${bridge}" iifname != "${bridge}" counter drop
    iifname "${bridge}" oifname != "${bridge}" counter drop
  }
}
`;
}
