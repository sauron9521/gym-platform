import { createRequire } from 'node:module';
import { defineConfig } from 'vitest/config';
import { reactDomTestAliases } from '../../tooling/vitest/react-dom.mjs';

const rendererPath = createRequire(import.meta.url).resolve('@testing-library/react');

// Keep real DOM-component tests isolated from the existing Node contract suite.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: reactDomTestAliases(rendererPath),
  },
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'happy-dom',
    server: { deps: { inline: true } },
    include: ['test/components/**/*.test.tsx', 'test/components/**/*.test.ts'],
    clearMocks: true,
    env: { OVRANTO_VITEST_DOM_RENDERER: rendererPath },
    setupFiles: ['../../tooling/vitest/react-dom.setup.mjs'],
  },
});
