// SA03b/SA03c/SA03e/SA03f diagnostic only. Do not use in the required workspace gate.
const base = require('./.dependency-cruiser.cjs');

module.exports = {
  ...base,
  options: {
    ...base.options,
    tsConfig: { fileName: 'apps/api/tsconfig.json' },
    // Exclude project artifacts, not installed package dist/build entrypoints.
    // Retain generated entrypoint edges, but never traverse generated implementations.
    exclude: {
      path: '^(?:apps|packages|tooling)/[^/]+/(?:\\.next|\\.expo|dist|build|coverage|generated)(?:/|$)',
    },
    doNotFollow: {
      path: 'node_modules|^apps/api/src/infra/database/generated(?:/|$)|^packages/api-client/src/generated(?:/|$)',
    },
    // Follow package exports using the API's native ESM runtime conditions.
    // This is not a TypeScript declaration-resolution or browser resolver.
    enhancedResolveOptions: {
      ...base.options.enhancedResolveOptions,
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'default'],
    },
  },
};
