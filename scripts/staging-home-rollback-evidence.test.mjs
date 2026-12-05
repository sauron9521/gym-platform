import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { writeFileSync, existsSync, symlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { components, identity, publisher } from './full-stack-release.mjs';
import {
  canonicalRepository,
  legacyRepository,
  repositoryId,
  artifactIdentity,
} from './repository-identity.mjs';
import { prepareHomeRelease } from './staging-home-release.mjs';
import { verifyArtifactRelease } from './full-stack-signed-staging.mjs';
import {
  buildRollbackEvidence,
  validateRollbackEvidence,
  collectSignedRollbackEvidence,
  homeReleaseEvidenceAdapter,
  rollbackWorkflow,
} from './staging-home-rollback-evidence.mjs';

vi.mock('./full-stack-signed-staging.mjs', async (original) => ({
  ...(await original()),
  verifyArtifactRelease: vi.fn(),
}));

function fixture() {
  const env = {
    GITHUB_ACTIONS: 'true',
    RUNNER_ENVIRONMENT: 'github-hosted',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REPOSITORY: canonicalRepository,
    GITHUB_REPOSITORY_ID: String(repositoryId),
    GITHUB_REF: 'refs/heads/main',
    GITHUB_WORKFLOW_REF: canonicalRepository + '/' + rollbackWorkflow + '@refs/heads/main',
    GITHUB_SHA: 'e'.repeat(40),
    GITHUB_WORKFLOW_SHA: 'e'.repeat(40),
    GITHUB_RUN_ID: '31',
    GITHUB_RUN_ATTEMPT: '2',
    CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_CROSS_ERA_FULL_STACK_ROLLBACK',
    PREVIOUS_SOURCE_SHA: 'a'.repeat(40),
    PREVIOUS_RELEASE_RUN_ID: '11',
    PREVIOUS_PUBLISH_SHA: 'c'.repeat(40),
    PREVIOUS_PUBLISH_RUN_ID: '12',
    TARGET_SOURCE_SHA: 'b'.repeat(40),
    TARGET_RELEASE_RUN_ID: '21',
    TARGET_PUBLISH_SHA: 'd'.repeat(40),
    TARGET_PUBLISH_RUN_ID: '22',
  };
  const requestFor = (repo, prefix) => ({
    currentRepository: canonicalRepository,
    artifactRepository: repo,
    sourceSha: env[prefix + '_SOURCE_SHA'],
    releaseRunId: env[prefix + '_RELEASE_RUN_ID'],
    publishSha: env[prefix + '_PUBLISH_SHA'],
    publishRun: env[prefix + '_PUBLISH_RUN_ID'],
  });
  const request = {
    project: 'ovranto-staging-home',
    confirmation: 'PREPARE_SIGNED_HOME_STAGING',
    previous: requestFor(legacyRepository, 'PREVIOUS'),
    target: requestFor(canonicalRepository, 'TARGET'),
    rollbackRunId: '31',
    rollbackWorkflowSha: env.GITHUB_SHA,
  };
  const images = (repo, offset) =>
    Object.fromEntries(
      components.map((c, i) => [
        c,
        artifactIdentity(repo).fullStackPrefix +
          c +
          '@sha256:' +
          (offset + i).toString(16).repeat(64),
      ]),
    );
  const pair = {
    previous: { sourceSha: request.previous.sourceSha, images: images(legacyRepository, 1) },
    target: { sourceSha: request.target.sourceSha, images: images(canonicalRepository, 7) },
  };
  const run = {
    id: 31,
    run_attempt: 2,
    head_sha: env.GITHUB_SHA,
    head_branch: 'main',
    event: 'workflow_dispatch',
    path: rollbackWorkflow,
    status: 'completed',
    conclusion: 'success',
    repository: { id: repositoryId, full_name: canonicalRepository },
  };
  const base = 'https://github.com/' + canonicalRepository;
  const signer = base + '/' + rollbackWorkflow + '@refs/heads/main';
  const certificate = {
    sourceRepositoryIdentifier: String(repositoryId),
    issuer: 'https://token.actions.githubusercontent.com',
    sourceRepositoryURI: base,
    sourceRepositoryDigest: env.GITHUB_SHA,
    sourceRepositoryRef: 'refs/heads/main',
    buildSignerURI: signer,
    subjectAlternativeName: { type: 'URI', value: signer },
    runInvocationURI: base + '/actions/runs/31/attempts/2',
  };
  const evidence = buildRollbackEvidence(env, pair);
  const calls = [];
  let directory;
  const execute = (command, args) => {
    assert.equal(command, 'gh');
    calls.push(args);
    if (args[0] === 'run') {
      directory = args.at(-1);
      assert.deepEqual(args, [
        'run',
        'download',
        '31',
        '--repo',
        canonicalRepository,
        '--name',
        'signed-rollback-evidence-31-2',
        '--dir',
        directory,
      ]);
      writeFileSync(join(directory, 'rollback-evidence.json'), JSON.stringify(evidence));
      return '';
    }
    if (args[0] === 'attestation') {
      assert.deepEqual(args, [
        'attestation',
        'verify',
        join(directory, 'rollback-evidence.json'),
        '--repo',
        canonicalRepository,
        '--signer-workflow',
        canonicalRepository + '/' + rollbackWorkflow,
        '--source-ref',
        'refs/heads/main',
        '--source-digest',
        env.GITHUB_SHA,
        '--predicate-type',
        'https://slsa.dev/provenance/v1',
        '--format',
        'json',
      ]);
      return JSON.stringify([{ verificationResult: { signature: { certificate } } }]);
    }
    if (args[1].includes('/actions/runs/')) return JSON.stringify(run);
    if (args[1].includes('/compare/'))
      return JSON.stringify({
        status: 'ahead',
        base_commit: { sha: request.previous.sourceSha },
        merge_base_commit: { sha: request.previous.sourceSha },
        ahead_by: 1,
        behind_by: 0,
      });
    assert.fail('unexpected operation');
  };
  return {
    env,
    request,
    pair,
    run,
    certificate,
    evidence,
    calls,
    execute,
    getDirectory: () => directory,
  };
}
test('producer binds verified cross-era pair, exact images, workflow identity and attempt', () => {
  const f = fixture();
  assert.deepEqual(validateRollbackEvidence(f.evidence, f.run, f.request).images, {
    previous: f.pair.previous.images,
    target: f.pair.target.images,
  });
  for (const change of [
    { GITHUB_RUN_ATTEMPT: '0' },
    { GITHUB_REPOSITORY_ID: '1' },
    { GITHUB_WORKFLOW_SHA: 'f'.repeat(40) },
    { GITHUB_RUN_ID: '21' },
    { RUNNER_ENVIRONMENT: 'self-hosted' },
    { GITHUB_EVENT_NAME: 'push' },
  ]) {
    assert.throws(() => buildRollbackEvidence({ ...f.env, ...change }, f.pair));
  }
  assert.throws(() =>
    buildRollbackEvidence(f.env, {
      ...f.pair,
      target: { ...f.pair.target, sourceSha: 'f'.repeat(40) },
    }),
  );
  assert.throws(() =>
    buildRollbackEvidence(f.env, {
      ...f.pair,
      target: { ...f.pair.target, images: { ...f.pair.target.images, runtime: 'latest' } },
    }),
  );
});
test('collects exact attempt artifact and verifies its certificate before returning evidence', () => {
  const f = fixture();
  assert.deepEqual(collectSignedRollbackEvidence(f.run, f.request, f.execute), f.evidence);
  assert.equal(f.calls.length, 2);
  assert.equal(existsSync(f.getDirectory()), false);
});
test('failed run, wrong attempt, source, signer, repository and changed release binding are rejected', () => {
  for (const mutate of [
    (f) => {
      f.run.conclusion = 'failure';
    },
    (f) => {
      f.run.head_sha = 'f'.repeat(40);
    },
    (f) => {
      f.certificate.runInvocationURI = f.certificate.runInvocationURI.replace(
        '/attempts/2',
        '/attempts/1',
      );
    },
    (f) => {
      f.certificate.sourceRepositoryIdentifier = '1';
    },
    (f) => {
      f.certificate.sourceRepositoryDigest = 'f'.repeat(40);
    },
    (f) => {
      f.certificate.buildSignerURI = 'https://github.com/other';
    },
    (f) => {
      f.evidence.binding.target.publishRun = '99';
    },
    (f) => {
      f.evidence.binding.runAttempt = 1;
    },
    (f) => {
      f.evidence.images.target.runtime = 'latest';
    },
    (f) => {
      f.evidence.outcome = 'FAIL';
    },
  ]) {
    const f = fixture();
    mutate(f);
    assert.throws(() => collectSignedRollbackEvidence(f.run, f.request, f.execute));
    if (f.getDirectory()) assert.equal(existsSync(f.getDirectory()), false);
  }
});
test('missing, extra, linked or unsigned artifact never passes', () => {
  for (const kind of ['missing', 'extra', 'symlink', 'signature']) {
    const f = fixture();
    let directory;
    const execute = (command, args) => {
      if (args[0] === 'run') {
        directory = args.at(-1);
        if (kind === 'missing') return '';
        if (kind === 'symlink') {
          symlinkSync('/etc/passwd', join(directory, 'rollback-evidence.json'));
          return '';
        }
        writeFileSync(join(directory, 'rollback-evidence.json'), JSON.stringify(f.evidence));
        if (kind === 'extra') writeFileSync(join(directory, 'extra'), 'x');
        return '';
      }
      throw new Error('no verified attestation');
    };
    assert.throws(() => collectSignedRollbackEvidence(f.run, f.request, execute));
    assert.equal(existsSync(directory), false);
  }
});
test('integrates into release plan and compares both independently verified digest sets', async () => {
  const f = fixture();
  const verified = (release, images) => {
    const source = identity(release.artifactRepository, release.sourceSha, release.releaseRunId);
    return {
      source,
      receipt: {
        source,
        publication: {
          commit: release.publishSha,
          runId: release.publishRun,
          workflow: publisher,
          ref: 'refs/heads/main',
        },
        images: Object.fromEntries(Object.entries(images).map(([c, ref]) => [c, { ref }])),
      },
    };
  };
  const previous = verified(f.request.previous, f.pair.previous.images),
    target = verified(f.request.target, f.pair.target.images);
  vi.mocked(verifyArtifactRelease)
    .mockReset()
    .mockResolvedValueOnce(previous)
    .mockResolvedValueOnce(target);
  const result = await prepareHomeRelease(
    f.request,
    homeReleaseEvidenceAdapter(f.request, f.execute),
  );
  assert.deepEqual(result.pair, f.pair);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(vi.mocked(verifyArtifactRelease).mock.calls.length, 2);
  const altered = structuredClone(target);
  altered.receipt.images.runtime.ref = altered.receipt.images.runtime.ref.replace(
    /sha256:.+$/,
    'sha256:' + 'f'.repeat(64),
  );
  vi.mocked(verifyArtifactRelease)
    .mockReset()
    .mockResolvedValueOnce(previous)
    .mockResolvedValueOnce(altered);
  await assert.rejects(
    prepareHomeRelease(f.request, homeReleaseEvidenceAdapter(f.request, f.execute)),
    /image set differs/,
  );
});
test('workflow signs only same-attempt output after successful read-only rehearsal', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/staging-integrated-rollback.yml', import.meta.url),
    'utf8',
  );
  const [rehearsal, signer] = workflow.split('  attest-evidence:');
  assert.ok(
    rehearsal.indexOf('run: node scripts/staging-integrated-rollback.mjs') <
      rehearsal.indexOf('name: Preserve successful canonical rehearsal evidence'),
  );
  assert.doesNotMatch(rehearsal, /id-token: write|attestations: write/);
  assert.match(signer, /needs: staging/);
  assert.ok(
    signer.includes(
      'name: unsigned-rollback-evidence-${{ github.run_id }}-${{ github.run_attempt }}',
    ),
  );
  assert.ok(
    signer.includes(
      'name: signed-rollback-evidence-${{ github.run_id }}-${{ github.run_attempt }}',
    ),
  );
  assert.ok(signer.indexOf('actions/attest@v4') < signer.indexOf('actions/upload-artifact@v7'));
  assert.doesNotMatch(signer, /always\(\)|continue-on-error|packages: write/);
});

test('canonical signed evidence binds both canonical releases and rejects cross-era substitution', () => {
  const f = fixture();
  f.env.CONFIRM_ROLLBACK_REHEARSAL = 'REHEARSE_CANONICAL_FULL_STACK_ROLLBACK';
  f.request.previous.artifactRepository = canonicalRepository;
  f.pair.previous.images = Object.fromEntries(
    Object.entries(f.pair.previous.images).map(([key, ref]) => [
      key,
      ref.replace(legacyRepository, canonicalRepository),
    ]),
  );
  const evidence = buildRollbackEvidence(f.env, f.pair);
  assert.equal(evidence.binding.previous.artifactRepository, canonicalRepository);
  assert.deepEqual(validateRollbackEvidence(evidence, f.run, f.request), evidence);
  assert.throws(() =>
    buildRollbackEvidence(
      { ...f.env, CONFIRM_ROLLBACK_REHEARSAL: 'REHEARSE_CROSS_ERA_FULL_STACK_ROLLBACK' },
      f.pair,
    ),
  );
  const wrong = structuredClone(f.request);
  wrong.previous.artifactRepository = legacyRepository;
  assert.throws(() => validateRollbackEvidence(evidence, f.run, wrong));
});
