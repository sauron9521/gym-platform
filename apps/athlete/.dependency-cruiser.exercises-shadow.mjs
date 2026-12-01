// F01.4 pilot. The required workspace graph uses the root configuration.
import base from '../../.dependency-cruiser.cjs';
const exercises = '^apps/athlete/src/features/exercises/';

const config = {
  ...base,
  forbidden: [
    ...base.forbidden,
    {
      name: 'athlete-exercises-public-entrypoint',
      severity: 'warn',
      from: { path: '^apps/athlete/src/', pathNot: exercises },
      to: { path: exercises, pathNot: exercises + '(?:index|create|details|client)\\.ts$' },
    },
  ],
  options: {
    ...base.options,
    tsConfig: { fileName: 'apps/athlete/tsconfig.json' },
    exclude: {
      path: '^(?:apps|packages|tooling)/[^/]+/(?:\\.next|\\.expo|dist|build|coverage|generated)(?:/|$)',
    },
    doNotFollow: {
      path: 'node_modules|^apps/api/src/infra/database/generated(?:/|$)|^packages/api-client/src/generated(?:/|$)',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'default'],
    },
  },
};

export default config;
