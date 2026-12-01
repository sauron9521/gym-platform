import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { join } from 'node:path';
import { components, builder, publisher } from './full-stack-release.mjs';
import { canonicalRepository, legacyRepository, artifactIdentity } from './repository-identity.mjs';
import { rollbackWorkflow } from './staging-home-rollback-evidence.mjs';
import { compareReleaseLineage } from './staging-release-pair.mjs';
import {
  validateReleaseCommand,
  releaseCommandEnvironment,
  createTrustedReleaseAdapter,
} from './staging-home-release-commands.mjs';

const repo = canonicalRepository;
const release = (artifactRepository, digit, id) => ({
  currentRepository: repo,
  artifactRepository,
  sourceSha: digit.repeat(40),
  releaseRunId: String(id),
  publishSha: (digit === 'a' ? 'c' : 'd').repeat(40),
  publishRun: String(id + 1),
});
const request = {
  project: 'ovranto-staging-home',
  confirmation: 'PREPARE_SIGNED_HOME_STAGING',
  previous: release(legacyRepository, 'a', 11),
  target: release(repo, 'b', 21),
  rollbackRunId: '31',
  rollbackWorkflowSha: 'e'.repeat(40),
};
const refs = [request.previous, request.target].flatMap((r, offset) =>
  components.map(
    (c, i) =>
      artifactIdentity(r.artifactRepository).fullStackPrefix +
      c +
      '@sha256:' +
      (offset * 6 + i + 1).toString(16).repeat(64),
  ),
);
const approved = new Set(refs);
const evidenceDir = '/tmp/home-rollback-evidence-abcdef';
const releaseDir = '/tmp/signed-full-stack-abcdef';
const bundleDir = join(releaseDir, 'attestation-abcdef');
const bundle = join(bundleDir, 'sha256:' + 'a'.repeat(64) + '.jsonl');
const manifest = join(releaseDir, 'manifest.json');
const receipt = join(releaseDir, 'receipt.json');
const paths = new Map([
  [evidenceDir, 'rollback-directory'],
  [join(evidenceDir, 'rollback-evidence.json'), 'rollback-file'],
  [releaseDir, 'release-directory'],
  [bundleDir, 'bundle-directory'],
  [bundle, 'bundle-file'],
  [manifest, 'release-file'],
  [receipt, 'release-file'],
]);
const checkPath = (p, k) => assert.equal(paths.get(p), k);
const verify = (subject, repository, workflow, commit, predicate, historical = false) => [
  'attestation',
  'verify',
  subject,
  '--repo',
  repository,
  '--signer-workflow',
  repository + '/' + workflow,
  '--source-ref',
  'refs/heads/main',
  '--source-digest',
  commit,
  '--predicate-type',
  predicate,
  ...(historical ? ['--bundle', bundle] : []),
  '--format',
  'json',
];
const provenance = 'https://slsa.dev/provenance/v1',
  sbom = 'https://spdx.dev/Document/v2.3';
const gh = (args, cwd) => validateReleaseCommand(request, 'gh', args, cwd, approved, checkPath);
const docker = (args) =>
  validateReleaseCommand(request, 'docker', args, undefined, approved, checkPath);

test('permits exact metadata, lineage and artifact retrieval for the approved release pair', () => {
  gh(['api', 'repos/' + repo]);
  gh(['api', 'repos/' + repo + '/actions/runs/31']);
  compareReleaseLineage(
    request.previous.sourceSha,
    request.target.sourceSha,
    repo,
    (command, args) => {
      assert.equal(command, 'gh');
      gh(args);
      return '{}';
    },
  );
  for (const r of [request.previous, request.target]) {
    gh(['api', 'repos/' + repo + '/actions/runs/' + r.releaseRunId]);
    gh(['api', 'repos/' + repo + '/actions/runs/' + r.publishRun]);
    gh([
      'api',
      'repos/' +
        repo +
        '/actions/workflows/ci.yml/runs?head_sha=' +
        r.sourceSha +
        '&branch=main&event=push&per_page=100',
    ]);
    gh([
      'run',
      'download',
      r.publishRun,
      '--repo',
      repo,
      '--name',
      'full-stack-digests-' + r.sourceSha + '-' + r.releaseRunId,
      '--dir',
      releaseDir,
    ]);
  }
  gh([
    'run',
    'download',
    '31',
    '--repo',
    repo,
    '--name',
    'signed-rollback-evidence-31-2',
    '--dir',
    evidenceDir,
  ]);
});

test('permits exact verified evidence, manifest, receipt and OCI provenance/SBOM commands across eras', () => {
  gh(
    verify(
      join(evidenceDir, 'rollback-evidence.json'),
      repo,
      rollbackWorkflow,
      request.rollbackWorkflowSha,
      provenance,
    ),
  );
  for (const [i, r] of [request.previous, request.target].entries()) {
    const historical = r.artifactRepository !== repo;
    gh(verify(manifest, r.artifactRepository, builder, r.sourceSha, provenance, historical));
    gh(verify(receipt, r.artifactRepository, publisher, r.publishSha, provenance, historical));
    if (historical)
      for (const subject of [manifest, receipt])
        gh(
          ['attestation', 'download', subject, '--repo', repo, '--predicate-type', provenance],
          bundleDir,
        );
    for (const ref of refs.slice(i * 6, i * 6 + 6)) {
      for (const predicate of [provenance, sbom]) {
        gh(
          verify(
            'oci://' + ref,
            r.artifactRepository,
            publisher,
            r.publishSha,
            predicate,
            historical,
          ),
        );
        if (historical)
          gh(
            [
              'attestation',
              'download',
              'oci://' + ref,
              '--repo',
              repo,
              '--predicate-type',
              predicate,
            ],
            bundleDir,
          );
      }
      docker(['pull', '--platform', 'linux/amd64', ref]);
      docker(['image', 'inspect', ref, '--format', '{{json .}}']);
    }
  }
});

test('rejects extra flags, other repositories, other run IDs, unexpected workspaces and mutable or unapproved images', () => {
  for (const args of [
    ['api', 'repos/' + repo, '--method', 'DELETE'],
    ['api', 'repos/other/repo'],
    ['api', 'repos/' + repo + '/actions/runs/99'],
    ['api', 'https://other.invalid/'],
    [
      'run',
      'download',
      '31',
      '--repo',
      repo,
      '--name',
      'signed-rollback-evidence-31-2',
      '--dir',
      '/etc',
    ],
    [
      'run',
      'download',
      '31',
      '--repo',
      repo,
      '--name',
      'signed-rollback-evidence-99-2',
      '--dir',
      evidenceDir,
    ],
    ['auth', 'token'],
    ['release', 'create', 'test'],
    verify(manifest, repo, builder, request.previous.sourceSha, provenance),
    verify(receipt, repo, publisher, 'f'.repeat(40), provenance),
    [
      ...verify('oci://' + refs[6], repo, publisher, request.target.publishSha, provenance),
      '--insecure-ignore-tlog',
    ],
    verify(
      'oci://' + refs[6].replace(/sha256:.+$/, 'sha256:' + 'f'.repeat(64)),
      repo,
      publisher,
      request.target.publishSha,
      provenance,
    ),
    verify('/etc/manifest.json', repo, builder, request.target.sourceSha, provenance),
  ])
    assert.throws(() => gh(args));
  for (const args of [
    ['push', refs[0]],
    ['run', refs[0]],
    ['pull', refs[0]],
    ['pull', '--platform', 'linux/arm64', refs[0]],
    ['pull', '--platform', 'linux/amd64', refs[0].split('@')[0] + ':latest'],
    [
      'pull',
      '--platform',
      'linux/amd64',
      refs[0].replace(/sha256:.+$/, 'sha256:' + 'f'.repeat(64)),
    ],
    ['image', 'inspect', refs[0], '--format', '{{.Config.Env}}'],
  ])
    assert.throws(() => docker(args));
  assert.throws(() =>
    validateReleaseCommand(
      request,
      'docker',
      ['pull', '--platform', 'linux/amd64', refs[0]],
      undefined,
      new Set(),
      checkPath,
    ),
  );
  assert.throws(() =>
    validateReleaseCommand(
      request,
      'gh',
      verify(
        'oci://' + refs[0],
        legacyRepository,
        publisher,
        request.previous.publishSha,
        provenance,
        true,
      ),
      undefined,
      new Set(),
      checkPath,
    ),
  );
  assert.throws(() =>
    gh(
      ['attestation', 'download', manifest, '--repo', repo, '--predicate-type', provenance],
      '/etc',
    ),
  );
  assert.throws(() =>
    validateReleaseCommand(request, 'bash', ['-c', 'true'], undefined, approved, checkPath),
  );
});

test('separate credentials, isolated gh and registry config, no inherited environment or token in Docker environment', () => {
  const github = 'fixture_github_read_token_123456',
    registry = { username: 'fixture-bot', token: 'fixture_registry_read_token_123456' };
  const env = releaseCommandEnvironment('/private/work', github, registry);
  assert.equal(env.gh.GH_TOKEN, github);
  assert.equal(env.gh.GH_HOST, 'github.com');
  assert.equal(env.gh.GH_PROMPT_DISABLED, '1');
  assert.equal(env.docker.DOCKER_CONFIG, '/private/work/docker');
  assert.deepEqual(Object.keys(env.docker).sort(), [
    'DOCKER_CONFIG',
    'HOME',
    'LANG',
    'LC_ALL',
    'PATH',
  ]);
  assert.equal(
    Buffer.from(env.config.auths['ghcr.io'].auth, 'base64').toString(),
    registry.username + ':' + registry.token,
  );
  assert.deepEqual(Object.keys(env.config), ['auths']);
  for (const invalid of [
    { ...registry, token: github },
    { ...registry, username: 'bad:user' },
    { ...registry, token: 'x' },
    { ...registry, helper: 'evil' },
  ])
    assert.throws(() => releaseCommandEnvironment('/private/work', github, invalid));
  assert.throws(() => releaseCommandEnvironment('/private/work', 'invalid', registry));
});

test('trusted adapter refuses missing approval guard before opening credential paths', () => {
  const guard = vi.fn(() => {
    throw new Error('not approved');
  });
  const verifyPath = vi.fn();
  assert.throws(() =>
    createTrustedReleaseAdapter(request, {
      guard,
      verifyPath,
      privateDirectory: '/etc/ovranto/staging-home',
      codeDirectory: '/opt/ovranto/staging-home',
    }),
  );
  assert.equal(guard.mock.calls.length, 1);
  assert.equal(verifyPath.mock.calls.length, 0);
});
