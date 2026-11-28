// Read-only contract for private, synthetic staging inputs. Never deploys.
import { constants } from 'node:fs';
import { lstat, open, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const example = new URL('../infra/proxy/staging.env.example', import.meta.url);
const privateKeys = ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'SMTP_URL', 'MAIL_FROM'];
const limit = 16_384;
const hex = /^[a-f0-9]{64}$/;

function requireValue(condition, reason) {
  if (!condition) throw new Error(reason);
}

// Intentionally restrict the accepted dotenv subset to literal ASCII assignments.
// Node and Compose agree on this subset; no shell expansion or duplicate keys.
export function parseLiteralEnv(text) {
  requireValue(typeof text === 'string' && text.length <= limit, 'Invalid environment size');
  const seen = new Set();
  for (const line of text.split('\n')) {
    if (!line || /^#[ -~]*$/.test(line)) continue;
    const entry = /^([A-Z][A-Z0-9_]*)=([A-Za-z0-9_.,:/@-]*)$/.exec(line);
    requireValue(entry && !seen.has(entry[1]), 'Invalid or duplicate literal assignment');
    seen.add(entry[1]);
  }
  const values = parseEnv(text);
  requireValue(Object.keys(values).length === seen.size, 'Unexpected dotenv interpretation');
  return values;
}

export async function validateStagingEnv(text) {
  const expected = parseLiteralEnv(await readFile(example, 'utf8'));
  const values = parseLiteralEnv(text);
  const allowed = new Set([...Object.keys(expected), ...privateKeys]);
  requireValue(
    Object.keys(values).length === allowed.size &&
      Object.keys(values).every((key) => allowed.has(key)),
    'Missing or unsupported staging setting',
  );
  for (const [key, value] of Object.entries(expected)) {
    requireValue(values[key] === value, 'Staging public contract mismatch: ' + key);
  }
  const db = /^postgresql:\/\/ovranto_staging:([a-f0-9]{64})@postgres:5432\/ovranto_staging$/.exec(
    values.DATABASE_URL,
  );
  const redis = /^redis:\/\/:([a-f0-9]{64})@redis:6379$/.exec(values.REDIS_URL);
  const smtp = /^smtps:\/\/staging:([a-f0-9]{64})@mailpit:465$/.exec(values.SMTP_URL);
  requireValue(db && redis && smtp, 'Non-fixture dependency endpoint or credentials');
  requireValue(hex.test(values.JWT_SECRET), 'Invalid staging JWT secret format');
  const secrets = [db[1], redis[1], smtp[1], values.JWT_SECRET];
  requireValue(
    secrets.every((secret) => new Set(secret).size >= 8),
    'Weak fixture secret',
  );
  requireValue(new Set(secrets).size === secrets.length, 'Reused fixture secret');
  requireValue(values.MAIL_FROM === 'fixture@example.test', 'Non-fixture sender');
  return values;
}

export async function readPrivateStagingEnv(directory) {
  requireValue(
    isAbsolute(directory) && resolve(directory) === directory,
    'Canonical absolute private directory required',
  );
  requireValue((await realpath(directory)) === directory, 'Symlinked directory forbidden');
  const parent = await lstat(directory);
  const uid = process.getuid?.();
  requireValue(
    uid !== undefined &&
      parent.isDirectory() &&
      parent.uid === uid &&
      (parent.mode & 0o7777) === 0o700,
    'Private directory must be owned by caller, mode 0700',
  );
  // This is an offline validation helper, not a race-proof privileged deployment loader.
  const file = await open(
    join(directory, '.env.staging'),
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const st = await file.stat();
    requireValue(
      st.isFile() &&
        st.uid === uid &&
        st.nlink === 1 &&
        (st.mode & 0o7777) === 0o600 &&
        st.size > 0 &&
        st.size <= limit,
      'Private regular file must be owned by caller, mode 0600, one link',
    );
    const buffer = Buffer.alloc(limit + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    requireValue(bytesRead === st.size, 'Unexpected private file size');
    return await validateStagingEnv(buffer.subarray(0, bytesRead).toString('utf8'));
  } finally {
    await file.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireValue(process.argv.length === 3, 'Expected private fixture directory');
    await readPrivateStagingEnv(process.argv[2]);
    process.stdout.write(
      'Private synthetic staging environment contract PASS; no deployment authorized.\n',
    );
  } catch {
    // Never log exceptions from filesystem, parsers, URLs or secret-bearing inputs.
    process.stderr.write('Private staging environment rejected; no deployment authorized.\n');
    process.exitCode = 1;
  }
}
