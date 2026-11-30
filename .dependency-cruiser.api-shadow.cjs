// SA03b/SA03c diagnostic only. Do not use in the required workspace gate.
const base = require('./.dependency-cruiser.cjs');

module.exports = {
  ...base,
  options: {
    ...base.options,
    tsConfig: { fileName: 'apps/api/tsconfig.json' },
    // Follow package exports using the API's native ESM runtime conditions.
    // This is not a TypeScript declaration-resolution or browser resolver.
    enhancedResolveOptions: {
      ...base.options.enhancedResolveOptions,
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'default'],
    },
  },
};
