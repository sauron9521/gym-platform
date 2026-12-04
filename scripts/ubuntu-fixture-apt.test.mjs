import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test.each([
  'infra/security/Dockerfile',
  'infra/bootstrap/Dockerfile',
  'infra/bootstrap/install-candidate.sh',
])('Ubuntu fixture APT downloads use bounded retry and fail-closed updates: %s', (path) => {
  const content = read(path);
  const commands = content
    .split('\n')
    .filter((line) => /\bapt-get\b.*\b(update|install -y)\b/.test(line));
  assert.ok(commands.length >= 2);
  for (const command of commands) {
    assert.match(command, /Acquire::Retries=5\b/);
    assert.match(command, /Acquire::http::Timeout=15\b/);
    assert.match(command, /Acquire::https::Timeout=15\b/);
    if (/\bupdate\b/.test(command)) assert.match(command, /APT::Update::Error-Mode=any\b/);
  }
  assert.doesNotMatch(
    content,
    /--allow-unauthenticated|AllowInsecureRepositories|Verify-Peer=false|Verify-Host=false|trusted=yes|--fix-missing/,
  );
});

test.each(['infra/security/Dockerfile', 'infra/bootstrap/install-candidate.sh'])(
  'only the two Ubuntu source URIs are rewritten in disposable fixture: %s',
  (path) => {
    const content = read(path);
    assert.match(
      content,
      /sed -i 's\|\^URIs: http:\/\/archive\\\.ubuntu\\\.com\/ubuntu\/\$\|URIs: http:\/\/azure\.archive\.ubuntu\.com\/ubuntu\/\|;s\|\^URIs: http:\/\/security\\\.ubuntu\\\.com\/ubuntu\/\$\|URIs: http:\/\/azure\.archive\.ubuntu\.com\/ubuntu\/\|'/,
    );
    assert.match(content, /grep -c '\^URIs: http:\/\/azure\.archive\.ubuntu\.com\/ubuntu\/\$'/);
    assert.doesNotMatch(
      content,
      /Check-Valid-Until=false|Check-Date=false|--allow-insecure-repositories|allow-downgrades/,
    );
  },
);
