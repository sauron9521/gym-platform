import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

test('Next and Mobile ESLint configurations enforce downward-only FSD shared imports', () => {
  const next = readFileSync(new URL('../tooling/config/eslint-next.mjs', import.meta.url), 'utf8');
  const mobile = readFileSync(new URL('../apps/mobile/eslint.config.js', import.meta.url), 'utf8');

  for (const config of [next, mobile]) {
    assert.match(config, /src\/shared\/\*\*\/\*\.\{ts,tsx\}/);
    assert.match(config, /no-restricted-imports/);
    assert.match(config, /@\/features\/\*\*/);
    assert.match(config, /@\/app\/\*\*/);
  }
  assert.match(next, /@\/widgets\/\*\*/);
  for (const layer of ['entities', 'features', 'widgets', 'pages', 'app']) {
    assert.ok(next.includes(`'@${layer}',`));
    assert.ok(next.includes(`'@${layer}/**',`));
  }
  assert.match(mobile, /@\/screens\/\*\*/);

  for (const [name, config, layers] of [
    ['Next', next, ['entities', 'features', 'widgets', 'pages', 'app']],
    ['Mobile', mobile, ['entities', 'features', 'widgets', 'screens', 'app']],
  ]) {
    for (const layer of layers) {
      assert.ok(config.includes(`'@/${layer}',`), `${name} must block the ${layer} barrel`);
      assert.ok(config.includes(`'@/${layer}/**',`), `${name} must block nested ${layer} imports`);
    }
  }
});

test('Athlete ESLint rejects legacy and new aliases from shared code', async () => {
  const { ESLint } = await import('eslint');
  const cwd = fileURLToPath(new URL('../apps/athlete/', import.meta.url));
  const eslint = new ESLint({ cwd });
  for (const specifier of [
    '@/features/example',
    '@features/example',
    '@widgets/example',
    '@app/example',
  ]) {
    const [result] = await eslint.lintText(`import '${specifier}';`, {
      filePath: 'src/shared/alias-boundary-probe.ts',
    });
    assert.ok(
      result.messages.some((message) => message.ruleId === 'no-restricted-imports'),
      specifier,
    );
  }
  const [allowed] = await eslint.lintText("import '@shared/example';", {
    filePath: 'src/shared/alias-boundary-probe.ts',
  });
  assert.ok(!allowed.messages.some((message) => message.ruleId === 'no-restricted-imports'));
});
