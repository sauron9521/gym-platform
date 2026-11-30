// SA03b diagnostic only. Do not use in the required workspace gate.
const base = require('./.dependency-cruiser.cjs');

module.exports = {
  ...base,
  options: { ...base.options, tsConfig: { fileName: 'apps/api/tsconfig.json' } },
};
