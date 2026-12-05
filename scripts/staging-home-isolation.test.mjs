import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  createHomeIsolation,
  dependencyCreate,
  validateIsolationNetwork,
  validateIsolationContainers,
} from './staging-home-isolation.mjs';
import {
  homeAppAddresses,
  homeSubnet,
  homeGateway,
  homeDynamicRange,
} from './staging-home-addresses.mjs';
import { homeFilterCandidate } from './staging-home-filter.mjs';
import { validateHomeCommand, hostPaths } from './staging-home-executor.mjs';
import { homeComposePrefix } from './staging-home-model.mjs';

const project = 'ovranto-staging-home',
  networkName = project + '_default',
  table = 'ovranto_staging_home';
const networkId = 'a'.repeat(64),
  bridge = 'br-aaaaaaaaaaaa';
const deps = ['postgres', 'redis', 'mailpit'];
const ports = homeAppAddresses;
const model = {
  services: Object.fromEntries(
    [...deps, ...Object.keys(ports)].map((s, i) => [
      s,
      { image: s + '@sha256:' + String(i + 1).repeat(64) },
    ]),
  ),
};
const makeContainer = (service, i, running = false) => ({
  Id: (i + 1).toString(16).repeat(64),
  Name: '/' + project + '-' + service + '-1',
  Config: {
    Image: model.services[service].image,
    Labels: {
      'com.docker.compose.project': project,
      'com.docker.compose.service': service,
      'com.docker.compose.oneoff': 'False',
    },
  },
  HostConfig: {
    NetworkMode: networkName,
    Privileged: false,
    PortBindings: {},
    RestartPolicy: { Name: 'no' },
  },
  State: { Running: running, Status: running ? 'running' : 'created' },
  NetworkSettings: {
    Networks: {
      [networkName]: {
        NetworkID: running ? networkId : '',
        ...(Object.hasOwn(homeAppAddresses, service)
          ? {
              IPAMConfig: { IPv4Address: homeAppAddresses[service] },
              IPAddress: running ? homeAppAddresses[service] : '',
            }
          : {}),
      },
    },
  },
});
function fixture() {
  const network = {
    Id: networkId,
    Name: networkName,
    Driver: 'bridge',
    Scope: 'local',
    Internal: true,
    Ingress: false,
    EnableIPv6: false,
    IPAM: { Config: [{ Subnet: homeSubnet, Gateway: homeGateway, IPRange: homeDynamicRange }] },
    Labels: { 'com.docker.compose.project': project, 'com.docker.compose.network': 'default' },
    Options: {},
    Containers: {},
  };
  const links = [{ ifname: bridge, ifindex: 10, linkinfo: { info_kind: 'bridge' } }];
  const containers = deps.map((s, i) => makeContainer(s, i));
  const tables = [];
  const chainSpec = [
    ['output_guard', 'output', 0],
    ['input_guard', 'input', -10],
    ['forwarded', 'forward', -10],
  ];
  const rules = {
    nftables: [
      { metainfo: { version: 'fixture' } },
      { table: { family: 'inet', name: table } },
      ...chainSpec.flatMap(([name, hook, prio], i) => [
        { chain: { family: 'inet', table, name, type: 'filter', hook, prio, policy: 'accept' } },
        ...Array.from(
          { length: name === 'output_guard' ? 4 : name === 'forwarded' ? 2 : 1 },
          (_, k) => ({ rule: { family: 'inet', table, chain: name, expr: [{ fixture: i, k }] } }),
        ),
      ]),
    ],
  };
  const events = [];
  const adapters = {
    async createDependencies() {
      events.push('create-dependencies');
    },
    async network() {
      events.push('network');
      return structuredClone(network);
    },
    async links(name) {
      assert.equal(name, bridge);
      return structuredClone(links);
    },
    async containers() {
      return structuredClone(containers);
    },
    async caddyUid() {
      return 997;
    },
    async listTables() {
      return structuredClone(tables);
    },
    async checkRules(text) {
      events.push('check');
      assert.match(text, /^create table inet ovranto_staging_home\n/);
      assert.ok(!text.includes('flush'));
    },
    async applyRules(text) {
      events.push('apply');
      assert.equal(
        text,
        'create table inet ' + table + '\n' + homeFilterCandidate({ caddyUid: 997, networkId }),
      );
    },
    async readRules() {
      events.push('read');
      return JSON.stringify(rules);
    },
  };
  return { network, links, containers, tables, rules, events, adapters };
}

test('creates only stopped dependencies, installs exact private firewall, and rechecks network and rules', async () => {
  const f = fixture(),
    isolation = createHomeIsolation(f.adapters);
  await assert.rejects(isolation.check());
  await isolation.prepare(model);
  assert.deepEqual(f.events.slice(0, 6), [
    'check',
    'create-dependencies',
    'network',
    'check',
    'apply',
    'read',
  ]);
  assert.equal(f.events.filter((e) => e === 'apply').length, 1);
  for (const c of f.containers) {
    c.State = { Running: true, Status: 'running' };
    c.NetworkSettings.Networks[networkName].NetworkID = networkId;
    f.network.Containers[c.Id] = {};
  }
  f.containers.push(makeContainer('api', 3, true));
  f.network.Containers[f.containers.at(-1).Id] = {};
  await isolation.check();
  await assert.rejects(isolation.prepare(model));
});

test('missing tool, existing table and failed dry-run stop before resource creation', async () => {
  const f = fixture();
  f.tables.push({ family: 'inet', name: table });
  await assert.rejects(createHomeIsolation(f.adapters).prepare(model));
  assert.deepEqual(f.events, []);
  const g = fixture();
  g.adapters.checkRules = async () => {
    throw new Error('nft unavailable');
  };
  await assert.rejects(createHomeIsolation(g.adapters).prepare(model));
  assert.deepEqual(g.events, []);
});

test('rejects untrusted bridge, foreign network member, incorrect image, non-loopback port and unexpected first-install state', async () => {
  for (const mutate of [
    (f) => {
      f.network.Internal = false;
    },
    (f) => {
      f.network.IPAM.Config[0].Subnet = '172.30.0.0/16';
    },
    (f) => {
      f.containers[0].HostConfig.RestartPolicy.Name = 'always';
    },
    (f) => {
      f.network.EnableIPv6 = true;
    },
    (f) => {
      f.network.Driver = 'macvlan';
    },
    (f) => {
      f.network.Labels['com.docker.compose.project'] = 'dev';
    },
    (f) => {
      f.network.Options['com.docker.network.bridge.gateway_mode_ipv4'] = 'isolated';
    },
    (f) => {
      f.containers[0].HostConfig.PublishAllPorts = true;
    },
    (f) => {
      f.network.Options['com.docker.network.bridge.name'] = 'docker0';
    },
    (f) => {
      f.network.Containers['f'.repeat(64)] = {};
    },
    (f) => {
      f.links[0].linkinfo.info_kind = 'dummy';
    },
    (f) => {
      f.containers[0].State.Running = true;
    },
    (f) => {
      f.containers[0].Config.Image = 'latest';
    },
    (f) => {
      f.containers[0].HostConfig.Privileged = true;
    },
    (f) => {
      f.containers[0].HostConfig.PortBindings = {
        '5432/tcp': [{ HostIp: '0.0.0.0', HostPort: '5432' }],
      };
    },
    (f) => {
      f.containers.push(makeContainer('api', 3));
    },
  ]) {
    const f = fixture();
    mutate(f);
    await assert.rejects(createHomeIsolation(f.adapters).prepare(model));
    assert.ok(!f.events.includes('apply'));
  }
  const f = fixture();
  f.containers.push(makeContainer('api', 3, true));
  f.containers.at(-1).HostConfig.PortBindings = {
    '3000/tcp': [{ HostIp: '127.0.0.1', HostPort: '3001' }],
  };
  assert.throws(() => validateIsolationContainers(f.containers, model, { networkId }));
});

test('rule drift, Caddy UID change, unexpected attachment or bridge replacement fails subsequent gates', async () => {
  for (const mutate of [
    (f) => {
      f.rules.nftables.at(-1).rule.expr = [];
    },
    (f) => {
      f.rules.nftables.pop();
    },
    (f) => {
      f.rules.nftables.push({ set: { name: 'foreign' } });
    },
    (f) => {
      f.adapters.caddyUid = async () => 998;
    },
    (f) => {
      f.links[0].ifindex++;
    },
    (f) => {
      f.network.Containers['f'.repeat(64)] = {};
    },
    (f) => {
      f.containers[0].Id = 'e'.repeat(64);
    },
    (f) => {
      f.containers[0].NetworkSettings.Networks.dev = { NetworkID: 'f'.repeat(64) };
    },
  ]) {
    const f = fixture(),
      isolation = createHomeIsolation(f.adapters);
    await isolation.prepare(model);
    mutate(f);
    await assert.rejects(isolation.check());
    assert.equal(f.events.filter((e) => e === 'apply').length, 1);
  }
});

test('failed transaction or malformed snapshot never establishes accepted isolation', async () => {
  const f = fixture(),
    isolation = createHomeIsolation(f.adapters);
  f.adapters.applyRules = async () => {
    throw new Error('transaction rejected');
  };
  await assert.rejects(isolation.prepare(model));
  await assert.rejects(isolation.check());
  const g = fixture(),
    other = createHomeIsolation(g.adapters);
  g.rules.nftables[2].chain.prio = 99;
  await assert.rejects(other.prepare(model));
  await assert.rejects(other.check());
});

test('exact dependency-only create command permitted, application create and arbitrary project refused', () => {
  const prefix = homeComposePrefix(hostPaths.inputs);
  validateHomeCommand([...prefix, ...dependencyCreate], 'install');
  assert.throws(() => validateHomeCommand([...prefix, ...dependencyCreate, 'api'], 'install'));
  assert.throws(() =>
    validateHomeCommand([...prefix, 'create', '--no-build', '--pull', 'never'], 'install'),
  );
  assert.throws(() =>
    validateHomeCommand(
      [...prefix.map((v) => (v === project ? 'dev' : v)), ...dependencyCreate],
      'install',
    ),
  );
  const rules = homeFilterCandidate({ caddyUid: 997, networkId });
  assert.match(rules, /hook input priority -10; policy accept;/);
  assert.match(rules, /ct state != \{ established, related \} counter drop/);
  assert.doesNotMatch(rules, /flush|5432|6379|:22/);
});

test('rejects wrong static application address even with unchanged Compose identity', () => {
  const f = fixture();
  const api = makeContainer('api', 3, true);
  f.containers.push(api);
  api.NetworkSettings.Networks[networkName].IPAddress = '172.30.240.15';
  assert.throws(() => validateIsolationContainers(f.containers, model, { networkId }));
});
