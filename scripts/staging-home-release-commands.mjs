// Trusted GH/GHCR command boundary. No CLI, login, push or container execution.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  constants,
  openSync,
  closeSync,
  fstatSync,
  readFileSync,
  lstatSync,
  realpathSync,
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
} from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { canonicalRepository, artifactIdentity } from './repository-identity.mjs';
import { components, builder, publisher } from './full-stack-release.mjs';
import { validateHomeReleaseRequest } from './staging-home-release.mjs';
import { rollbackWorkflow, homeReleaseEvidenceAdapter } from './staging-home-rollback-evidence.mjs';

const repo = canonicalRepository;
const host = ['--host', 'unix:///var/run/docker.sock'];
const same = isDeepStrictEqual;
const lineageProjection =
  '{status, base_commit: {sha: .base_commit.sha}, merge_base_commit: {sha: .merge_base_commit.sha}, ahead_by, behind_by}';
const predicates = ['https://slsa.dev/provenance/v1', 'https://spdx.dev/Document/v2.3'];
const tokenPattern = /^[A-Za-z0-9_-]{20,512}$/;

function imageRef(ref, repository) {
  return (
    typeof ref === 'string' &&
    components.some((component) => {
      const prefix = artifactIdentity(repository).fullStackPrefix + component + '@sha256:';
      return ref.startsWith(prefix) && /^[a-f0-9]{64}$/.test(ref.slice(prefix.length));
    })
  );
}

// Command arguments are generated from the exact approved request, never
// accepted as an arbitrary shell/gh/docker command line.
export function validateReleaseCommand(
  request,
  command,
  args,
  cwd,
  approvedRefs = new Set(),
  checkPath,
) {
  validateHomeReleaseRequest(request);
  assert.equal(typeof checkPath, 'function');
  assert.ok(Array.isArray(args) && args.every((v) => typeof v === 'string'));
  const releases = [request.previous, request.target];
  const api = [
    ['api', 'repos/' + repo],
    ['api', 'repos/' + repo + '/actions/runs/' + request.rollbackRunId],
    [
      'api',
      'repos/' + repo + '/compare/' + request.previous.sourceSha + '...' + request.target.sourceSha,
      '--jq',
      lineageProjection,
    ],
    ...releases.flatMap((r) => [
      ['api', 'repos/' + repo + '/actions/runs/' + r.releaseRunId],
      ['api', 'repos/' + repo + '/actions/runs/' + r.publishRun],
      [
        'api',
        'repos/' +
          repo +
          '/actions/workflows/ci.yml/runs?head_sha=' +
          r.sourceSha +
          '&branch=main&event=push&per_page=100',
      ],
    ]),
  ];
  if (command === 'docker') {
    assert.equal(cwd, undefined);
    const ref = args[0] === 'pull' ? args[3] : args[2];
    assert.ok(approvedRefs.has(ref) && releases.some((r) => imageRef(ref, r.artifactRepository)));
    assert.ok(
      same(args, ['pull', '--platform', 'linux/amd64', ref]) ||
        same(args, ['image', 'inspect', ref, '--format', '{{json .}}']),
    );
    return;
  }
  assert.equal(command, 'gh');
  if (api.some((a) => same(a, args))) {
    assert.equal(cwd, undefined);
    return;
  }
  if (args[0] === 'run') {
    assert.equal(cwd, undefined);
    const directory = args.at(-1);
    const rollbackName = new RegExp(
      '^signed-rollback-evidence-' + request.rollbackRunId + '-[1-9][0-9]*$',
    );
    if (
      rollbackName.test(args[6]) &&
      same(args, [
        'run',
        'download',
        request.rollbackRunId,
        '--repo',
        repo,
        '--name',
        args[6],
        '--dir',
        directory,
      ])
    ) {
      checkPath(directory, 'rollback-directory');
      return;
    }
    assert.ok(
      releases.some((r) =>
        same(args, [
          'run',
          'download',
          r.publishRun,
          '--repo',
          repo,
          '--name',
          'full-stack-digests-' + r.sourceSha + '-' + r.releaseRunId,
          '--dir',
          directory,
        ]),
      ),
    );
    checkPath(directory, 'release-directory');
    return;
  }
  assert.equal(args[0], 'attestation');
  const subject = args[2];
  const isOci = subject?.startsWith('oci://');
  if (isOci) assert.ok(approvedRefs.has(subject.slice(6)));
  if (args[1] === 'download') {
    // Historical-era attestation lookup; only subjects within the verified
    // evidence pair or exact manifest/receipt files in our private workspace.
    assert.ok(
      releases.some(
        (r) =>
          r.artifactRepository !== repo &&
          (isOci ? imageRef(subject.slice(6), r.artifactRepository) : true),
      ),
    );
    assert.ok(predicates.includes(args[6]));
    assert.ok(
      same(args, ['attestation', 'download', subject, '--repo', repo, '--predicate-type', args[6]]),
    );
    checkPath(cwd, 'bundle-directory');
    if (!isOci) checkPath(subject, 'release-file');
    return;
  }
  assert.equal(args[1], 'verify');
  assert.equal(cwd, undefined);
  const make = (repository, workflow, commit, predicate, historical) => {
    const list = [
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
    ];
    if (historical) {
      list.push('--bundle', args[14]);
    }
    return [...list, '--format', 'json'];
  };
  if (!isOci && basename(subject) === 'rollback-evidence.json') {
    checkPath(subject, 'rollback-file');
    assert.ok(
      same(args, make(repo, rollbackWorkflow, request.rollbackWorkflowSha, predicates[0], false)),
    );
    return;
  }
  const match = releases.find((r) => {
    if (isOci && !imageRef(subject.slice(6), r.artifactRepository)) return false;
    const manifest = !isOci && basename(subject) === 'manifest.json';
    const receipt = !isOci && basename(subject) === 'receipt.json';
    if (!isOci && !manifest && !receipt) return false;
    return (isOci ? predicates : [predicates[0]]).some((p) =>
      same(
        args,
        make(
          r.artifactRepository,
          manifest ? builder : publisher,
          manifest ? r.sourceSha : r.publishSha,
          p,
          r.artifactRepository !== repo,
        ),
      ),
    );
  });
  assert.ok(match);
  if (!isOci) checkPath(subject, 'release-file');
  if (match.artifactRepository !== repo) checkPath(args[14], 'bundle-file');
}

// Check real temporary directories produced by the existing verifier. They
// must be owned by the executor and inaccessible to ordinary host users.
function checkWorkspace(path, kind) {
  assert.equal(typeof path, 'string');
  assert.equal(tmpdir(), '/tmp');
  const temp = lstatSync('/tmp');
  assert.ok(
    temp.isDirectory() && !temp.isSymbolicLink() && temp.uid === 0 && (temp.mode & 0o1000) !== 0,
  );
  assert.equal(realpathSync(path), path);
  const uid = process.getuid();
  const directory = (p) => {
    const st = lstatSync(p);
    assert.ok(
      st.isDirectory() && !st.isSymbolicLink() && st.uid === uid && (st.mode & 0o7777) === 0o700,
    );
  };
  const file = (p) => {
    const st = lstatSync(p);
    assert.ok(
      st.isFile() &&
        !st.isSymbolicLink() &&
        st.uid === uid &&
        st.nlink === 1 &&
        !(st.mode & 0o022) &&
        st.size > 0 &&
        st.size <= 16 * 1024 * 1024,
    );
  };
  const releaseDirectory = (p) => {
    assert.match(p, /^\/tmp\/signed-full-stack-[A-Za-z0-9]{6}$/);
    directory(p);
  };
  const rollbackDirectory = (p) => {
    assert.match(p, /^\/tmp\/home-rollback-evidence-[A-Za-z0-9]{6}$/);
    directory(p);
  };
  if (kind === 'release-directory') return releaseDirectory(path);
  if (kind === 'rollback-directory') return rollbackDirectory(path);
  if (kind === 'release-file') {
    assert.ok(['manifest.json', 'receipt.json'].includes(basename(path)));
    releaseDirectory(dirname(path));
    return file(path);
  }
  if (kind === 'rollback-file') {
    assert.equal(basename(path), 'rollback-evidence.json');
    rollbackDirectory(dirname(path));
    return file(path);
  }
  const bundle = kind === 'bundle-directory' ? path : dirname(path);
  assert.match(basename(bundle), /^attestation-[A-Za-z0-9]{6}$/);
  releaseDirectory(dirname(bundle));
  directory(bundle);
  if (kind === 'bundle-directory') return;
  assert.equal(kind, 'bundle-file');
  assert.match(basename(path), /^sha256[:-][a-f0-9]{64}\.jsonl$/);
  file(path);
}

function readCredential(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    assert.ok(
      stat.isFile() &&
        stat.uid === 0 &&
        stat.nlink === 1 &&
        (stat.mode & 0o7777) === 0o600 &&
        stat.size > 0 &&
        stat.size <= 1024,
    );
    return readFileSync(fd, 'utf8');
  } finally {
    closeSync(fd);
  }
}

export function releaseCommandEnvironment(directory, githubToken, registry) {
  assert.ok(typeof githubToken === 'string' && tokenPattern.test(githubToken));
  assert.ok(
    typeof registry.username === 'string' &&
      /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(registry.username),
  );
  assert.ok(typeof registry.token === 'string' && tokenPattern.test(registry.token));
  assert.notEqual(githubToken, registry.token);
  assert.ok(same(Object.keys(registry).sort(), ['token', 'username']));
  const base = {
    PATH: '/usr/bin:/bin',
    HOME: directory,
    LANG: 'C',
    LC_ALL: 'C',
    DOCKER_CONFIG: join(directory, 'docker'),
  };
  return {
    gh: {
      ...base,
      GH_CONFIG_DIR: join(directory, 'gh'),
      GH_HOST: 'github.com',
      GH_TOKEN: githubToken,
      GH_PROMPT_DISABLED: '1',
      GH_NO_UPDATE_NOTIFIER: '1',
      GH_NO_EXTENSION_UPDATE_NOTIFIER: '1',
    },
    docker: base,
    config: {
      auths: {
        'ghcr.io': {
          auth: Buffer.from(registry.username + ':' + registry.token).toString('base64'),
        },
      },
    },
  };
}

// guard checks active lock, consumed exact approval, and trusted installation.
// verifyPath is the existing root-owned path verifier; no unprivileged fallback.
export function createTrustedReleaseAdapter(
  request,
  { guard, verifyPath, privateDirectory, codeDirectory },
) {
  guard();
  validateHomeReleaseRequest(request);
  assert.equal(privateDirectory, '/etc/ovranto/staging-home');
  assert.equal(codeDirectory, '/opt/ovranto/staging-home');
  const approvedRefs = new Set();
  const execute = (command, args, cwd) => {
    let directory;
    try {
      guard();
      validateReleaseCommand(request, command, args, cwd, approvedRefs, checkWorkspace);
      const binary = command === 'gh' ? '/usr/bin/gh' : '/usr/bin/docker';
      verifyPath(binary, 'executable');
      const credentialDir = join(privateDirectory, 'release-credentials');
      verifyPath(credentialDir, 'directory');
      assert.equal(lstatSync(credentialDir).mode & 0o7777, 0o700);
      const githubPath = join(credentialDir, 'github-token');
      const registryPath = join(credentialDir, 'registry.json');
      verifyPath(githubPath, 'file');
      verifyPath(registryPath, 'file');
      const githubToken = readCredential(githubPath).trim();
      const registry = JSON.parse(readCredential(registryPath));
      directory = mkdtempSync(join(privateDirectory, 'release-command-'));
      const environment = releaseCommandEnvironment(directory, githubToken, registry);
      mkdirSync(join(directory, 'gh'), { mode: 0o700 });
      mkdirSync(join(directory, 'docker'), { mode: 0o700 });
      writeFileSync(join(directory, 'docker', 'config.json'), JSON.stringify(environment.config), {
        flag: 'wx',
        mode: 0o600,
      });
      return execFileSync(binary, command === 'docker' ? [...host, ...args] : args, {
        cwd: cwd ?? codeDirectory,
        env: environment[command],
        encoding: 'utf8',
        timeout: 300_000,
        maxBuffer: 16 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch {
      throw new Error('Trusted release command rejected or failed');
    } finally {
      if (directory) rmSync(directory, { recursive: true, force: true });
    }
  };
  return homeReleaseEvidenceAdapter(request, execute, (evidence) => {
    approvedRefs.clear();
    for (const ref of [
      ...Object.values(evidence.images.previous),
      ...Object.values(evidence.images.target),
    ])
      approvedRefs.add(ref);
  });
}
