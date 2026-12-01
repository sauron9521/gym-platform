// Inactive HST03 candidate: private synthetic inputs, no Docker or activation.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, X509Certificate, createPrivateKey } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, lstat, mkdir, open, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixtureEnv } from './staging-env-fixture.mjs';
import { readPrivateStagingEnv } from './staging-env-preflight.mjs';

const modes = {
  '.env.staging': 0o600,
  '.env.bootstrap': 0o600,
  'users.acl': 0o444,
  'smtp.crt': 0o444,
  'smtp.key': 0o444,
  'smtp.auth': 0o444,
};
const hex = /^[a-f0-9]{64}$/;
const day = 86_400_000;
function requireInput(condition) {
  if (!condition) throw new Error('Invalid private staging input contract');
}

async function privateDirectory(directory) {
  requireInput(isAbsolute(directory) && resolve(directory) === directory);
  requireInput((await realpath(directory)) === directory);
  const st = await lstat(directory);
  requireInput(st.isDirectory() && st.uid === process.getuid?.() && (st.mode & 0o7777) === 0o700);
}

async function readPrivate(directory, name) {
  const file = await open(
    join(directory, name),
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const st = await file.stat();
    requireInput(
      st.isFile() &&
        st.uid === process.getuid?.() &&
        st.nlink === 1 &&
        (st.mode & 0o7777) === modes[name] &&
        st.size > 0 &&
        st.size <= 16_384,
    );
    const buffer = Buffer.alloc(16_385);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    requireInput(bytesRead === st.size);
    return buffer.subarray(0, bytesRead).toString('utf8');
  } finally {
    await file.close();
  }
}

function dependencies(values) {
  const redis = new URL(values.REDIS_URL).password;
  const smtp = new URL(values.SMTP_URL).password;
  return {
    redisAcl:
      'user default on resetpass #' +
      createHash('sha256').update(redis).digest('hex') +
      ' ~* &* +@all -@dangerous\n',
    smtpAuth: 'staging:' + smtp + '\n',
    secrets: [new URL(values.DATABASE_URL).password, redis, smtp, values.JWT_SECRET],
  };
}

export async function checkHomeInputs(directory, now = Date.now()) {
  await privateDirectory(dirname(directory));
  await privateDirectory(directory);
  const names = await readdir(directory);
  requireInput(
    names.length === Object.keys(modes).length && names.every((name) => Object.hasOwn(modes, name)),
  );
  const values = await readPrivateStagingEnv(directory);
  const { redisAcl, smtpAuth, secrets } = dependencies(values);
  const bootstrap = (await readPrivate(directory, '.env.bootstrap')).match(
    /^STAGING_BOOTSTRAP_PASSWORD=([a-f0-9]{64})\n$/,
  )?.[1];
  requireInput(
    typeof bootstrap === 'string' &&
      hex.test(bootstrap) &&
      new Set(bootstrap).size >= 8 &&
      !secrets.includes(bootstrap),
  );
  requireInput((await readPrivate(directory, 'users.acl')) === redisAcl);
  requireInput((await readPrivate(directory, 'smtp.auth')) === smtpAuth);
  const cert = new X509Certificate(await readPrivate(directory, 'smtp.crt'));
  const key = createPrivateKey(await readPrivate(directory, 'smtp.key'));
  requireInput(
    cert.ca && cert.checkHost('mailpit', { subject: 'never', wildcards: false }) === 'mailpit',
  );
  requireInput(cert.checkIssued(cert) && cert.verify(cert.publicKey) && cert.checkPrivateKey(key));
  requireInput(Date.parse(cert.validFrom) <= now && Date.parse(cert.validTo) - now >= 14 * day);
  // No secret-bearing result or stdout. The later loader has its own authorization.
}

export async function createHomeInputs(directory) {
  requireInput(isAbsolute(directory) && resolve(directory) === directory);
  await privateDirectory(dirname(directory));
  // Exclusive creation; never regenerate an existing bundle or rotate credentials.
  await mkdir(directory, { mode: 0o700 });
  try {
    const save = async (name, value) => {
      const path = join(directory, name);
      await writeFile(path, value, { flag: 'wx', mode: 0o600 });
      await chmod(path, modes[name]);
    };
    await save('.env.staging', await makeFixtureEnv());
    const values = await readPrivateStagingEnv(directory);
    const { redisAcl, smtpAuth } = dependencies(values);
    await save(
      '.env.bootstrap',
      'STAGING_BOOTSTRAP_PASSWORD=' + randomBytes(32).toString('hex') + '\n',
    );
    await save('users.acl', redisAcl);
    await save('smtp.auth', smtpAuth);
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '90',
        '-subj',
        '/CN=mailpit',
        '-addext',
        'subjectAltName=DNS:mailpit',
        '-addext',
        'basicConstraints=critical,CA:TRUE',
        '-keyout',
        join(directory, 'smtp.key'),
        '-out',
        join(directory, 'smtp.crt'),
      ],
      { stdio: 'ignore', timeout: 30_000 },
    );
    await chmod(join(directory, 'smtp.key'), modes['smtp.key']);
    await chmod(join(directory, 'smtp.crt'), modes['smtp.crt']);
    await checkHomeInputs(directory);
  } catch {
    // Only this newly created directory under the trusted private parent.
    await rm(directory, { recursive: true, force: true });
    throw new Error('Private candidate input creation rejected');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , action, directory] = process.argv;
    requireInput(
      process.argv.length === 4 && ['init-candidate', 'check-candidate'].includes(action),
    );
    if (action === 'init-candidate') await createHomeInputs(directory);
    else await checkHomeInputs(directory);
    process.stdout.write(
      'Private synthetic home staging input candidate PASS; no deployment authorized.\n',
    );
  } catch {
    process.stderr.write(
      'Private home staging input candidate rejected; no deployment authorized.\n',
    );
    process.exitCode = 1;
  }
}
