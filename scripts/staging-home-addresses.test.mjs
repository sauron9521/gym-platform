import assert from 'node:assert/strict';
import { test } from 'vitest';
import { assertHomeSubnetAvailable, collectExistingCidrs } from './staging-home-addresses.mjs';
test('refuses exact, broader, narrower and host-route overlaps, accepts disjoint networks', () => {
  assert.doesNotThrow(() =>
    assertHomeSubnetAvailable(['192.168.31.0/24', '172.19.0.0/16', '172.30.241.0/24']),
  );
  for (const cidr of [
    '172.30.240.0/24',
    '172.30.0.0/16',
    '172.16.0.0/12',
    '172.30.240.128/25',
    '172.30.240.10',
    '0.0.0.0/0',
    'garbage',
    '172.30.240.1/33',
  ])
    assert.throws(() => assertHomeSubnetAvailable([cidr]));
});
test('checks Docker allocations, non-default routes and interface prefixes', () => {
  const cidrs = collectExistingCidrs(
    [{ IPAM: { Config: [{ Subnet: '172.18.0.0/16' }, { Subnet: 'fd00::/64' }] } }],
    [{ dst: 'default' }, { dst: '172.30.240.10' }],
    [{ addr_info: [{ family: 'inet', local: '192.168.31.131', prefixlen: 24 }] }],
  );
  assert.deepEqual(cidrs, ['172.18.0.0/16', '172.30.240.10', '192.168.31.131/24']);
  assert.throws(() => assertHomeSubnetAvailable(cidrs));
});
