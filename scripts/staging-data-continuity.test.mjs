import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  schemaFingerprint,
  validateLedger,
  assertForwardLedger,
  assertDataContinuity,
} from './staging-data-continuity.mjs';

const row = (name, hash = 'a') => ({
  name,
  checksum: hash.repeat(64),
  finished: true,
  rolledBack: false,
});
const ledger = [row('baseline')];
const schema = (key) =>
  '-- PostgreSQL database dump\n\\restrict ' +
  key +
  '\nCREATE TABLE example (id int);\n\\unrestrict ' +
  key;
test('schema fingerprint ignores pg_dump random restriction wrappers but binds schema and ledger', () => {
  assert.equal(schemaFingerprint(schema('abc'), ledger), schemaFingerprint(schema('xyz'), ledger));
  assert.notEqual(
    schemaFingerprint(schema('abc'), ledger),
    schemaFingerprint(schema('abc').replace('int', 'text'), ledger),
  );
  assert.notEqual(
    schemaFingerprint(schema('abc'), ledger),
    schemaFingerprint(schema('abc'), [row('baseline', 'b')]),
  );
});
test('migration ledger rejects empty, unfinished, rolled back, duplicate and malformed entries', () => {
  for (const invalid of [
    [],
    [row('baseline'), row('baseline')],
    [{ ...row('baseline'), finished: false }],
    [{ ...row('baseline'), rolledBack: true }],
    [{ ...row('baseline'), checksum: 'bad' }],
  ])
    assert.throws(() => validateLedger(invalid));
});
test('forward ledger preserves every previously applied checksum', () => {
  assertForwardLedger(ledger, [...ledger, row('expand', 'b')]);
  assertForwardLedger(ledger, ledger);
  assert.throws(() => assertForwardLedger(ledger, [row('expand', 'b')]));
  assert.throws(() => assertForwardLedger(ledger, [row('baseline', 'b')]));
});
function snapshot() {
  return {
    resources: {
      ids: { postgres: 'a'.repeat(64), redis: 'b'.repeat(64), mailpit: 'c'.repeat(64) },
      volumes: Object.fromEntries(
        ['avatars', 'staging-db', 'staging-redis'].map((n) => [
          n,
          'ovranto-integrated-' + 'a'.repeat(16) + '_' + n,
        ]),
      ),
    },
    row: 'd'.repeat(64),
    redisValue: 'd'.repeat(64),
    avatarHash: 'e'.repeat(64),
    ttl: 3600,
  };
}
test('same resources, retained values and nonincreasing positive TTL pass', () => {
  const a = snapshot(),
    b = structuredClone(a);
  b.ttl = 3599;
  assertDataContinuity(a, b);
});
test('missing state, recreated dependencies, changed row, Redis or media and reset/expired TTL fail', () => {
  for (const mutate of [
    (x) => {
      delete x.row;
    },
    (x) => {
      x.row = 'f'.repeat(64);
    },
    (x) => {
      x.redisValue = 'f'.repeat(64);
    },
    (x) => {
      x.avatarHash = 'f'.repeat(64);
    },
    (x) => {
      x.resources.ids.redis = 'f'.repeat(64);
    },
    (x) => {
      delete x.resources.volumes.avatars;
    },
    (x) => {
      x.ttl = 0;
    },
    (x) => {
      x.ttl = 3601;
    },
    (x) => {
      x.ttl = 1.2;
    },
  ]) {
    const a = snapshot(),
      b = structuredClone(a);
    mutate(b);
    assert.throws(() => assertDataContinuity(a, b));
  }
  assert.throws(() => assertDataContinuity({}, {}));
  const a = snapshot();
  a.ttl = 10;
  const b = structuredClone(a);
  b.ttl = 11;
  assert.throws(() => assertDataContinuity(a, b));
});
