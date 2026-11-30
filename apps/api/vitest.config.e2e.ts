import { fileURLToPath } from 'node:url';

import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

import { ApiE2eSequencer } from './test/support/e2e-sequencer.js';

dotenv.config({ path: '.env.test' });

export default defineConfig({
  resolve: {
    // Native package imports point to dist at runtime. Vitest must resolve
    // the aliases to source to preserve Nest provider/class identity.
    tsconfigPaths: true,
    alias: {
      '#interfaces': fileURLToPath(new URL('./src/interfaces', import.meta.url)),
      '#core': fileURLToPath(new URL('./src/core', import.meta.url)),
      '#common': fileURLToPath(new URL('./src/common', import.meta.url)),
      '#infra': fileURLToPath(new URL('./src/infra', import.meta.url)),
      '#src': fileURLToPath(new URL('./src', import.meta.url)),
      '#prisma': fileURLToPath(new URL('./src/infra/database/generated/prisma', import.meta.url)),
    },
  },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    fileParallelism: false,
    sequence: { sequencer: ApiE2eSequencer },
  },
});
