import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import {
  readConfiguredApiOrigin as athlete,
  getApiUpstreamOrigin,
} from '../apps/athlete/src/shared/api/upstream.mjs';
import {
  readConfiguredApiOrigin as trainer,
  getTrainerApiOrigin,
} from '../apps/trainer/src/shared/api/upstream.mjs';
import {
  readConfiguredApiOrigin as admin,
  getAdminApiOrigin,
} from '../apps/admin/src/shared/api/upstream.mjs';

const canonical = 'OVRANTO_API_INTERNAL_URL';
const legacy = 'GYM_API_INTERNAL_URL';
const origin = 'https://api.example.test';
const profiles = [
  ['athlete', athlete, getApiUpstreamOrigin],
  ['trainer', trainer, getTrainerApiOrigin],
  ['admin', admin, getAdminApiOrigin],
];

for (const [app, read, validate] of profiles) {
  test(app + ': canonical and legacy origins are validated and normalized independently', () => {
    for (const env of [
      { [canonical]: origin },
      { [legacy]: origin },
      { [canonical]: origin, [legacy]: ' ' },
      { [canonical]: ' ', [legacy]: origin },
      { [canonical]: origin + '/', [legacy]: 'HTTPS://API.EXAMPLE.TEST:443' },
    ]) {
      assert.equal(read(env), origin);
    }
    assert.equal(read({}), undefined);
    assert.equal(read({ [canonical]: ' ', [legacy]: ' ' }), undefined);
    assert.equal(validate(read({}), { requireConfigured: false }), 'http://localhost:3001');
    assert.throws(() => validate(read({}), { requireConfigured: true }), /explicitly configured/);
    assert.throws(() => read({ [canonical]: origin, [legacy]: 'http://other.test' }), /disagree/);
    for (const invalid of [
      'file:///tmp/private',
      'ftp://api.example.test',
      'not-an-origin',
      'https://user:private-token@api.example.test',
      'https://@api.example.test',
      origin + '/other',
      origin + '/other/..',
      origin + '/?',
      origin + '/#',
      origin + '?secret=private-token',
      origin + '/#private-token',
      'https://[broken',
      'https://api.example.test\\other',
      'https://api.example.test:99999',
    ]) {
      for (const key of [canonical, legacy]) {
        for (const other of [undefined, origin]) {
          const env = { [key]: invalid, [key === canonical ? legacy : canonical]: other };
          assert.throws(
            () => read(env),
            (error) =>
              /HTTP\(S\) origin/.test(error.message) &&
              !error.message.includes('private-token') &&
              !error.message.includes(invalid),
          );
        }
      }
    }
  });

  test(app + ': both Docker build/runtime inputs pin the fixed private origin', () => {
    const docker = readFileSync(new URL('../apps/' + app + '/Dockerfile', import.meta.url), 'utf8');
    assert.equal((docker.match(/OVRANTO_API_INTERNAL_URL=http:\/\/api:3000/g) ?? []).length, 2);
    assert.equal((docker.match(/GYM_API_INTERNAL_URL=http:\/\/api:3000/g) ?? []).length, 2);
    const cmd = JSON.parse(docker.match(/^CMD (\[.*\])$/m)[1]);
    assert.match(
      cmd[2],
      /process\.env\.OVRANTO_API_INTERNAL_URL!=='http:\/\/api:3000'\|\|process\.env\.GYM_API_INTERNAL_URL!=='http:\/\/api:3000'/,
    );
  });
}
