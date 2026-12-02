import assert from 'node:assert/strict';
import { test } from 'vitest';
import { mkdtempSync, readFileSync, lstatSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { components } from './full-stack-release.mjs';
import { canonicalRepository, legacyRepository, artifactIdentity } from './repository-identity.mjs';
import {
  projectRuntime,
  buildLocalAcceptance,
  validateLocalAcceptance,
  firewallDigest,
  writeLocalAcceptance,
} from './staging-home-acceptance.mjs';
const project = 'ovranto-staging-home';
const services = ['postgres', 'redis', 'mailpit', 'api', 'landing', 'web', 'trainer', 'admin'];
const dependencies = {
  ...parse(
    readFileSync(new URL('../infra/docker/compose.staging.stateful.yaml', import.meta.url), 'utf8'),
  ).services,
  ...parse(
    readFileSync(new URL('../infra/docker/compose.staging.mail.yaml', import.meta.url), 'utf8'),
  ).services,
};
function fixture() {
  const release = (artifactRepository, digit, run) => ({
    currentRepository: canonicalRepository,
    artifactRepository,
    sourceSha: digit.repeat(40),
    releaseRunId: String(run),
    publishSha: (digit === 'a' ? 'c' : 'd').repeat(40),
    publishRun: String(run + 1),
  });
  const request = {
    project,
    confirmation: 'PREPARE_SIGNED_HOME_STAGING',
    previous: release(legacyRepository, 'a', 11),
    target: release(canonicalRepository, 'b', 21),
    rollbackRunId: '31',
    rollbackWorkflowSha: 'e'.repeat(40),
  };
  const images = Object.fromEntries(
    components.map((c, i) => [
      c,
      artifactIdentity(canonicalRepository).fullStackPrefix +
        c +
        '@sha256:' +
        String(i + 1).repeat(64),
    ]),
  );
  const summary = {
    project,
    sourceSha: request.target.sourceSha,
    images,
    rollback: { runId: '31', runAttempt: 1, workflowSha: request.rollbackWorkflowSha },
  };
  const network = {
    Id: 'f'.repeat(64),
    Name: project + '_default',
    Labels: { 'com.docker.compose.project': project },
    Internal: true,
    Driver: 'bridge',
  };
  const containers = services.map((service, i) => ({
    Id: String(i + 1).repeat(64),
    Name: '/' + project + '-' + service + '-1',
    Image: 'sha256:' + String(i + 1).repeat(64),
    Config: {
      Labels: {
        'com.docker.compose.project': project,
        'com.docker.compose.service': service,
        'com.docker.compose.oneoff': 'False',
        'com.docker.compose.config-hash': 'c'.repeat(64),
      },
      Image: dependencies[service]?.image ?? images[service === 'api' ? 'runtime' : service],
      Env: ['SECRET=never-persist'],
    },
    HostConfig: {
      NetworkMode: network.Name,
      Privileged: false,
      RestartPolicy: { Name: 'unless-stopped' },
    },
    State: { Status: 'running', Running: true, Health: { Status: 'healthy' } },
  }));
  const volumes = ['avatars', 'staging-db', 'staging-redis'].map((v) => ({
    Name: project + '_' + v,
    Driver: 'local',
    Labels: { 'com.docker.compose.project': project },
    Options: {},
  }));
  const observed = projectRuntime(network, containers, volumes);
  const digest = '1'.repeat(64);
  return { request, summary, network, containers, volumes, observed, digest };
}
test('local acceptance binds release, healthy runtime and rule digest without raw secrets or authorization', () => {
  const f = fixture();
  const record = buildLocalAcceptance(
    f.summary,
    f.request,
    f.observed,
    f.digest,
    new Date('2026-12-02T00:00:00Z'),
  );
  assert.deepEqual(
    validateLocalAcceptance(record, f.request, f.observed, f.digest),
    record.accepted,
  );
  assert.equal(record.bootAuthorized, false);
  assert.equal(record.ingressEnabled, false);
  assert.ok(!JSON.stringify(record).includes('never-persist'));
  assert.equal(Object.keys(record.accepted.containers).length, 8);
});
test('rejects missing, foreign, unhealthy or changed runtime and mismatched release or firewall', () => {
  for (const mutate of [
    (f) => {
      f.containers.pop();
    },
    (f) => {
      f.containers[0].Config.Labels['com.docker.compose.project'] = 'dev';
    },
    (f) => {
      f.containers[0].State.Health.Status = 'unhealthy';
    },
    (f) => {
      f.network.Internal = false;
    },
    (f) => {
      f.volumes.pop();
    },
    (f) => {
      f.volumes[0].Options.device = '/dev/foreign';
    },
    (f) => {
      f.summary.rollback.runId = '32';
    },
    (f) => {
      f.summary.sourceSha = 'd'.repeat(40);
    },
  ]) {
    const f = fixture();
    mutate(f);
    assert.throws(() =>
      buildLocalAcceptance(
        f.summary,
        f.request,
        projectRuntime(f.network, f.containers, f.volumes),
        f.digest,
      ),
    );
  }
  const f = fixture(),
    record = buildLocalAcceptance(f.summary, f.request, f.observed, f.digest);
  assert.throws(() => validateLocalAcceptance(record, f.request, f.observed, '2'.repeat(64)));
  const other = structuredClone(f.observed);
  other.containers.api.id = 'e'.repeat(64);
  assert.throws(() => validateLocalAcceptance(record, f.request, other, f.digest));
  assert.throws(() =>
    validateLocalAcceptance({ ...record, bootAuthorized: true }, f.request, f.observed, f.digest),
  );
  assert.throws(() =>
    validateLocalAcceptance({ ...record, ingressEnabled: true }, f.request, f.observed, f.digest),
  );
});
test('exclusive durable publication preserves first record and does not leave temporary files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'home-acceptance-test-'));
  try {
    const path = join(dir, 'local-acceptance.json');
    writeLocalAcceptance(path, { first: true });
    assert.equal(lstatSync(path).mode & 0o7777, 0o600);
    assert.equal(lstatSync(path).nlink, 1);
    assert.throws(() => writeLocalAcceptance(path, { first: false }));
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), { first: true });
    assert.deepEqual(readdirSync(dir), ['local-acceptance.json']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('stateless firewall digest ignores metainfo and detects rule drift', () => {
  const rows = [
    { table: { name: 'ovranto_staging_home', family: 'inet' } },
    ...Array.from({ length: 8 }, (_, i) => ({ fixture: i })),
  ];
  const first = firewallDigest(
    JSON.stringify({ nftables: [{ metainfo: { version: 'a' } }, ...rows] }),
  );
  assert.equal(
    first,
    firewallDigest(JSON.stringify({ nftables: [{ metainfo: { version: 'b' } }, ...rows] })),
  );
  rows[1].fixture = 99;
  assert.notEqual(first, firewallDigest(JSON.stringify({ nftables: rows })));
  assert.throws(() => firewallDigest(JSON.stringify({ nftables: rows.slice(1) })));
});
test('read-only candidate unit has no enablement, boot mutation, or migration command', () => {
  const unit = readFileSync(
    new URL('../infra/services/ovranto-staging-home-check.service', import.meta.url),
    'utf8',
  );
  assert.match(unit, /^Requisite=docker.service$/m);
  assert.match(unit, /^ExecStart=.*staging-home-acceptance.mjs check-running$/m);
  assert.match(unit, /^AssertPathExists=\/etc\/ovranto\/staging-home\/local-acceptance.json$/m);
  assert.doesNotMatch(unit, /^\[Install\]|^ExecStartPre=|^ExecStop=|^ExecReload=|^Restart=/m);
});
