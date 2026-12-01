import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { getTrainerApiOrigin, readConfiguredApiOrigin } from './src/shared/api/upstream.mjs';

const nextConfig: NextConfig = {
  ...(process.env.GYM_TRAINER_STANDALONE === 'true'
    ? {
        output: 'standalone',
        outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
      }
    : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@ovranto/api-client', '@ovranto/i18n', '@ovranto/ui-web'],
  async rewrites() {
    return [
      {
        source: '/backend/:path*',
        destination: getTrainerApiOrigin(readConfiguredApiOrigin()) + '/:path*',
      },
    ];
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(nextConfig);
