// Disposable fixture probes only; no production backup/restore or rollback commands.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const fixtureId = /^[a-f0-9]{32}$/;

// pg_dump 17 emits a random psql restriction key on each invocation.
// Remove only these two wrapper lines; schema content must still be bound.
export function schemaFingerprint(schema, ledger) {
  assert.equal(typeof schema, 'string');
  assert.ok(schema.includes('PostgreSQL database dump'));
  validateLedger(ledger);
  const normalized = schema.replace(/^\\(?:un)?restrict [A-Za-z0-9]+\r?$/gm, '');
  return digest(JSON.stringify([normalized, ledger]));
}

export function validateLedger(ledger) {
  assert.ok(Array.isArray(ledger) && ledger.length > 0);
  const names = new Set();
  for (const row of ledger) {
    assert.match(row.name, /^[A-Za-z0-9_-]+$/);
    assert.match(row.checksum, /^[a-f0-9]{64}$/);
    assert.equal(row.finished, true);
    assert.equal(row.rolledBack, false);
    assert.ok(!names.has(row.name));
    names.add(row.name);
  }
  return ledger;
}

export function assertForwardLedger(previous, target) {
  validateLedger(previous);
  validateLedger(target);
  const byName = new Map(target.map((row) => [row.name, row]));
  for (const row of previous) assert.deepEqual(byName.get(row.name), row);
}

export function assertDataContinuity(before, after) {
  for (const snapshot of [before, after]) {
    assert.ok(snapshot.resources && snapshot.resources.ids && snapshot.resources.volumes);
    assert.deepEqual(Object.keys(snapshot.resources.ids).sort(), ['mailpit', 'postgres', 'redis']);
    assert.deepEqual(Object.keys(snapshot.resources.volumes).sort(), [
      'avatars',
      'staging-db',
      'staging-redis',
    ]);
    for (const id of Object.values(snapshot.resources.ids)) assert.match(id, /^[a-f0-9]{64}$/);
    for (const name of Object.values(snapshot.resources.volumes))
      assert.match(name, /^ovranto-integrated-[a-f0-9]{16}_(avatars|staging-db|staging-redis)$/);
    for (const value of [snapshot.row, snapshot.redisValue, snapshot.avatarHash])
      assert.match(value, /^[a-f0-9]{64}$/);
    assert.ok(Number.isInteger(snapshot.ttl) && snapshot.ttl > 0 && snapshot.ttl <= 3600);
  }
  assert.deepEqual(after.resources, before.resources);
  assert.equal(after.row, before.row);
  assert.equal(after.redisValue, before.redisValue);
  assert.equal(after.avatarHash, before.avatarHash);
  assert.ok(Number.isInteger(after.ttl) && after.ttl > 0 && after.ttl <= before.ttl);
}

export function createDataProbe({ compose, docker, model, validate }, media) {
  assert.match(model.name, /^ovranto-integrated-[a-f0-9]{16}$/);
  const actual = JSON.parse(compose('config', '--format', 'json'));
  validate(actual);
  assert.deepEqual(actual, model);
  assert.equal(actual.networks.default.internal, true);
  const id = randomBytes(16).toString('hex');
  assert.match(id, fixtureId);
  const marker = randomBytes(32).toString('hex');
  const avatar = id + '.png';
  const key = 'fixture:continuity:' + id;
  const pg = (...args) =>
    compose(
      'exec',
      '-T',
      'postgres',
      'sh',
      '-ec',
      'export PGPASSWORD="$STAGING_DB_PASSWORD"; exec "$@"',
      'pg',
      ...args,
    );
  const dbArgs = ['-h', '127.0.0.1', '-U', 'ovranto_staging', '-d', 'ovranto_staging'];
  const sql = (statement) =>
    pg('psql', '-X', '-Atq', '-v', 'ON_ERROR_STOP=1', ...dbArgs, '-c', statement);
  const redis = (...args) => compose('exec', '-T', 'redis', 'redis-cli', '--raw', ...args);
  const resources = () => {
    const ids = Object.fromEntries(
      ['postgres', 'redis', 'mailpit'].map((service) => {
        const container = compose('ps', '-q', service);
        assert.match(container, /^[a-f0-9]{12,64}$/);
        const info = JSON.parse(docker('inspect', container))[0];
        assert.equal(info.Config.Labels['com.docker.compose.project'], model.name);
        assert.equal(info.Config.Labels['com.docker.compose.service'], service);
        assert.equal(info.State.Running, true);
        return [service, info.Id];
      }),
    );
    const volumes = Object.fromEntries(
      Object.entries(model.volumes).map(([name, volume]) => {
        assert.equal(volume.name, model.name + '_' + name);
        const info = JSON.parse(docker('volume', 'inspect', volume.name))[0];
        assert.equal(info.Labels['com.docker.compose.project'], model.name);
        assert.equal(info.Labels['com.docker.compose.volume'], name);
        return [name, info.Name];
      }),
    );
    return { ids, volumes };
  };
  const ledger = () =>
    validateLedger(
      JSON.parse(
        sql(
          "SELECT coalesce(json_agg(json_build_object('name',migration_name,'checksum',checksum,'finished',finished_at IS NOT NULL,'rolledBack',rolled_back_at IS NOT NULL) ORDER BY migration_name),'[]'::json)::text FROM public._prisma_migrations",
        ),
      ),
    );
  const fingerprint = () => {
    const migrations = ledger();
    return {
      ledger: migrations,
      fingerprint: schemaFingerprint(
        pg('pg_dump', ...dbArgs, '--schema-only', '--no-owner', '--no-acl'),
        migrations,
      ),
    };
  };
  const read = () => {
    const row = sql("SELECT value FROM public.ovranto_rehearsal_continuity WHERE id='" + id + "'");
    assert.equal(row, marker);
    const redisValue = redis('GET', key);
    assert.equal(redisValue, marker);
    const ttl = Number(redis('TTL', key));
    assert.ok(Number.isInteger(ttl) && ttl > 0 && ttl <= 3600);
    const avatarHash = media.hash(avatar);
    assert.equal(avatarHash, digest(marker));
    return { resources: resources(), row, redisValue, ttl, avatarHash, ...fingerprint() };
  };
  const backupDir = '/tmp/ovranto-continuity-' + id;
  const backup = () => {
    // The private archive stays inside the disposable PostgreSQL container.
    pg(
      'sh',
      '-ec',
      'umask 077; mkdir "$1"; pg_dump -h 127.0.0.1 -U ovranto_staging -d ovranto_staging -Fc --no-owner --no-acl -f "$1/db.dump"; sha256sum "$1/db.dump" | cut -d " " -f1 > "$1/db.sha256"',
      'backup',
      backupDir,
    );
    const expected = pg('cat', backupDir + '/db.sha256');
    assert.match(expected, /^[a-f0-9]{64}$/);
    const verify = () => {
      assert.equal(pg('sha256sum', backupDir + '/db.dump').split(/\s+/)[0], expected);
      const listing = pg('pg_restore', '--list', backupDir + '/db.dump');
      assert.match(listing, /TABLE DATA public ovranto_rehearsal_continuity/);
      assert.match(listing, /TABLE DATA public _prisma_migrations/);
      return expected;
    };
    verify();
    return { sha256: expected, verify };
  };
  return {
    seed() {
      resources();
      assert.equal(
        sql("SELECT current_user || ':' || current_database()"),
        'ovranto_staging:ovranto_staging',
      );
      sql(
        "CREATE TABLE public.ovranto_rehearsal_continuity(id text PRIMARY KEY,value text NOT NULL); INSERT INTO public.ovranto_rehearsal_continuity VALUES ('" +
          id +
          "','" +
          marker +
          "')",
      );
      assert.equal(redis('SET', key, marker, 'EX', '3600', 'NX'), 'OK');
      media.write(avatar, marker);
      return read();
    },
    read,
    backup,
    // Only the disposable fixture uses this hook to exercise archive tamper refusal.
    tamperBackupForFixture() {
      pg('sh', '-ec', 'printf x >> "$1/db.dump"', 'tamper', backupDir);
    },
  };
}
