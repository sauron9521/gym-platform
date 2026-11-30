import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/entities',
                '@/entities/**',
                '@entities',
                '@entities/**',
                '@/features',
                '@/features/**',
                '@features',
                '@features/**',
                '@/widgets',
                '@/widgets/**',
                '@widgets',
                '@widgets/**',
                '@/pages',
                '@/pages/**',
                '@pages',
                '@pages/**',
                '@/app',
                '@/app/**',
                '@app',
                '@app/**',
              ],
              message: 'FSD shared code must not depend on higher layers.',
            },
          ],
        },
      ],
    },
  },
]);
