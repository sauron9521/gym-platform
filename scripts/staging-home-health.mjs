// Fixed first-install smoke commands reused from the hosted rehearsal.
// No arbitrary container exec, production recipient or public request.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { probeIntegratedApi, probeIntegratedWeb } from './staging-integrated-runner.mjs';
import { probeStagingMail } from './full-stack-staging-mail.mjs';

function commands(stage) {
  const result = [];
  const capture = (...args) => result.push(args);
  if (stage === 'api') {
    probeIntegratedApi(capture);
    probeStagingMail(capture);
  } else {
    assert.equal(stage, 'web');
    probeIntegratedWeb(capture);
  }
  return result;
}

export function validateHomeProbeCommand(args, prefix) {
  assert.ok(
    ['api', 'web']
      .flatMap(commands)
      .some((command) => isDeepStrictEqual(args, [...prefix, ...command])),
    'Unexpected home health probe',
  );
}

export function createHomeHealth({ guard, execute, prefix, environment }) {
  let stage = 'initial';
  return {
    async probeApi() {
      assert.equal(stage, 'initial');
      stage = 'failed';
      for (const command of commands('api')) {
        await guard();
        await execute([...prefix, ...command], environment);
      }
      stage = 'api';
    },
    async probeWeb() {
      assert.equal(stage, 'api');
      stage = 'failed';
      for (const command of commands('web')) {
        await guard();
        await execute([...prefix, ...command], environment);
      }
      stage = 'complete';
    },
    assertComplete() {
      assert.equal(stage, 'complete');
    },
  };
}
