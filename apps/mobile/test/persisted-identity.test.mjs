import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'vitest';

const require = createRequire(import.meta.url);
const { resolveAppConfig } = require('../app.config.js');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = JSON.parse(read('../app.json')).expo;
const eas = JSON.parse(read('../eas.json'));

// These are compatibility contracts, not target brand spelling. Change only
// with a reviewed identity transition and supported-version upgrade evidence.
test('ordinary profiles preserve the installation and update identity', () => {
  assert.equal(app.name, 'OVRANTO');
  assert.equal(app.slug, 'gym-platform');
  assert.equal(app.scheme, 'gymplatform');
  assert.equal(eas.cli.appVersionSource, 'remote');
  const config = {
    ...app,
    android: { ...app.android, package: 'example.fixture.android' },
    ios: { ...app.ios, bundleIdentifier: 'example.fixture.ios' },
    extra: { eas: { projectId: 'synthetic-project' } },
  };
  for (const profile of ['development', 'preview', 'production']) {
    assert.equal(eas.build[profile].channel, profile);
    const resolved = resolveAppConfig(config, { EAS_BUILD_PROFILE: profile });
    assert.equal(resolved.slug, 'gym-platform');
    assert.equal(resolved.scheme, 'gymplatform');
    assert.equal(resolved.android.package, config.android.package);
    assert.equal(resolved.ios.bundleIdentifier, config.ios.bundleIdentifier);
    assert.deepEqual(resolved.extra.eas, config.extra.eas);
  }
  assert.equal(eas.build['reminder-qa'].channel, 'reminder-qa');
});

test('credential and encrypted draft storage retain exact protected namespaces', () => {
  const token = read('../src/features/auth/model/refresh-token-store.ts');
  assert.match(token, /const KEY = 'gym-platform\.refresh-token\.v1';/);
  assert.match(token, /getItemAsync\(KEY\)/);
  assert.match(token, /setItemAsync\(KEY, refreshToken,/);
  assert.match(token, /deleteItemAsync\(KEY\)/);
  assert.match(token, /WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
  const draft = read('../src/features/workouts/model/encrypted-draft-storage.ts');
  assert.match(draft, /const DATABASE = 'ovranto-offline-draft-v1\.db';/);
  assert.match(draft, /const MARKER = 'gym-platform\.offline-draft-owner\.v1';/);
  assert.match(draft, /getItemAsync\(MARKER, KEY_OPTIONS\)/);
  assert.match(draft, /setItemAsync\(MARKER,/);
  assert.match(draft, /WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
  assert.ok(
    app.plugins.some(
      (plugin) =>
        Array.isArray(plugin) && plugin[0] === 'expo-sqlite' && plugin[1].useSQLCipher === true,
    ),
  );
});

test('device and account settings retain their distinct versioned keys', () => {
  assert.ok(
    read('../src/features/app-settings/model/account-workout-preferences.ts').includes(
      '`gym-platform:app-settings:v1:${accountId}:${field}`',
    ),
  );
  assert.ok(
    read('../src/features/app-settings/model/account-workout-preferences.ts').includes(
      '`gym-platform:app-settings:v2:${accountId}:confirmed-workout-preferences`',
    ),
  );
  assert.ok(
    read('../src/features/app-settings/model/app-settings-store.ts').includes(
      '`gym-platform:app-settings:v1:${accountId}:${preference}`',
    ),
  );
  assert.match(
    read('../src/shared/config/theme-provider.tsx'),
    /const STORAGE_KEY = 'gym-platform:preferred-theme';/,
  );
  assert.match(
    read('../src/shared/i18n/locale-provider.tsx'),
    /const STORAGE_KEY = 'gym-platform:preferred-locale';/,
  );
  assert.match(
    read('../src/features/notifications/lib/native-reminder-reconciliation.ts'),
    /REMINDER_PREFIX = 'ovranto\.workout-reminder\.';/,
  );
});
