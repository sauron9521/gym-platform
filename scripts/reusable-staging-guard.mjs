import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { assertRepositoryContext } from './repository-identity.mjs';
import { validateRequest } from './full-stack-signed-staging.mjs';
import { validateIntegratedRequest } from './staging-integrated-runner.mjs';

// The reusable workflow sees the caller's GitHub context. Only the two
// existing manual main entrypoints may use it, with their own confirmation.
export function validateRehearsalCaller(env, checkoutSha) {
  const repository = assertRepositoryContext(env);
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.match(checkoutSha, /^[a-f0-9]{40}$/);
  assert.equal(checkoutSha, env.GITHUB_SHA);
  switch (env.REHEARSAL_MODE) {
    case 'full-stack':
      assert.equal(
        env.GITHUB_WORKFLOW_REF,
        repository + '/.github/workflows/staging-full-stack.yml@refs/heads/main',
      );
      assert.equal(env.CONFIRM_INTEGRATED, '');
      return validateRequest(env);
    case 'integrated':
      assert.equal(
        env.GITHUB_WORKFLOW_REF,
        repository + '/.github/workflows/staging-integrated.yml@refs/heads/main',
      );
      assert.equal(env.CONFIRM_STAGING, '');
      return validateIntegratedRequest(env);
    default:
      throw new Error('Unsupported staging rehearsal mode');
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2);
  validateRehearsalCaller(
    process.env,
    execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  );
  console.log('Read-only staging caller and request validated');
}
