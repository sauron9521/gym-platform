import assert from 'node:assert/strict';
import { isIPv4 } from 'node:net';

// A dedicated candidate range, never auto-selected or silently changed.
export const homeSubnet = '172.30.240.0/24';
export const homeGateway = '172.30.240.1';
export const homeDynamicRange = '172.30.240.128/25';
export const homeAppAddresses = Object.freeze({
  api: '172.30.240.10',
  landing: '172.30.240.11',
  web: '172.30.240.12',
  trainer: '172.30.240.13',
  admin: '172.30.240.14',
});
export const homeAppPort = 3000;
export const homeIpam = Object.freeze({
  subnet: homeSubnet,
  gateway: homeGateway,
  ip_range: homeDynamicRange,
});

function interval(cidr) {
  assert.equal(typeof cidr, 'string');
  const parts = cidr.split('/');
  assert.ok(parts.length <= 2 && isIPv4(parts[0]));
  const bits = parts[1] === undefined ? 32 : Number(parts[1]);
  assert.ok(Number.isInteger(bits) && bits >= 0 && bits <= 32);
  if (parts.length === 2) assert.equal(parts[1], String(bits));
  const address = parts[0].split('.').reduce((n, x) => n * 256 + Number(x), 0);
  const size = 2 ** (32 - bits);
  const start = Math.floor(address / size) * size;
  return [start, start + size - 1];
}

export function assertHomeSubnetAvailable(cidrs) {
  assert.ok(Array.isArray(cidrs));
  const [start, end] = interval(homeSubnet);
  for (const cidr of cidrs) {
    const [lo, hi] = interval(cidr);
    assert.ok(hi < start || lo > end, 'Staging subnet overlaps existing network');
  }
}

// Use exact Docker-reported IPv4 allocation and routing data. Ignore only
// the ordinary default route; broader non-default routes still conflict.
export function collectExistingCidrs(networks, routes, interfaces) {
  assert.ok(Array.isArray(networks) && Array.isArray(routes) && Array.isArray(interfaces));
  const cidrs = [];
  for (const n of networks) {
    assert.ok(Array.isArray(n.IPAM?.Config ?? []));
    for (const c of n.IPAM?.Config ?? []) {
      assert.equal(typeof c.Subnet, 'string');
      if (!c.Subnet.includes(':')) cidrs.push(c.Subnet);
    }
  }
  for (const r of routes) {
    assert.equal(typeof r.dst, 'string');
    if (r.dst !== 'default') cidrs.push(r.dst);
  }
  for (const nic of interfaces) {
    assert.ok(Array.isArray(nic.addr_info));
    for (const a of nic.addr_info) {
      if (a.family === 'inet') cidrs.push(a.local + '/' + a.prefixlen);
    }
  }
  return cidrs;
}
