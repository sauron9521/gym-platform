import base from '../../.dependency-cruiser.cjs';

/** App-specific resolver with exact adopted slice entrypoints; advisory only. */
export function clientEntrypointShadow(app, surfaces) {
  const source = '^apps/' + app + '/src/';
  return {
    ...base,
    forbidden: [
      ...base.forbidden,
      ...Object.entries(surfaces).map(([slice, files]) => {
        const path = source + slice + '/';
        return {
          name: app + '-' + slice.replaceAll('/', '-') + '-public-entrypoint',
          severity: 'warn',
          from: { path: source, pathNot: path },
          to: { path, pathNot: path + '(?:' + files.join('|') + ')\\.ts$' },
        };
      }),
    ],
    options: {
      ...base.options,
      tsConfig: { fileName: 'apps/' + app + '/tsconfig.json' },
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
}
