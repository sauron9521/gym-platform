/**
 * Initial declarative replacement for a subset of custom import-boundary checks.
 * Existing Nest and workspace architecture guards remain authoritative.
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: 'datetime-library-owner',
      severity: 'error',
      comment: 'Use @ovranto/datetime instead of direct date library imports.',
      from: {
        path: '^(?:apps|packages|tooling)/[^/]+/(?:src|app|test|tests|e2e)/',
        pathNot: '^packages/datetime/',
      },
      to: {
        // Match resolved node_modules paths as well as unresolved specifiers.
        path: '(?:^|(?:^|/)node_modules/)(?:date-fns(?:-tz)?|@date-fns/[^/]+|luxon|dayjs|moment(?:-timezone)?|@js-temporal/polyfill)(?:/|$)',
      },
    },
    {
      name: 'datetime-no-competing-library',
      severity: 'error',
      comment: 'The approved datetime implementation uses only date-fns and @date-fns/tz.',
      from: { path: '^packages/datetime/(?:src|test|tests)/' },
      to: {
        path: '(?:^|(?:^|/)node_modules/)(?:date-fns-tz|@date-fns/(?!tz(?:/|$))[^/]+|luxon|dayjs|moment(?:-timezone)?|@js-temporal/polyfill)(?:/|$)',
      },
    },
    {
      name: 'datetime-no-outward-workspace-imports',
      severity: 'error',
      comment: 'Datetime is a leaf technical package; domain and apps depend on it.',
      from: { path: '^packages/datetime/src/' },
      to: {
        path: '^(?:apps|packages|tooling)/[^/]+/(?:src|app|test|tests|e2e)/',
        pathNot: '^packages/datetime/',
      },
    },
    {
      name: 'no-cross-app-source-imports',
      severity: 'error',
      comment: 'Applications must not import source code from other applications.',
      from: { path: '^apps/([^/]+)/src/' },
      to: { path: '^apps/[^/]+/src/', pathNot: '^apps/$1/' },
    },
    {
      name: 'no-app-source-in-shared-packages',
      severity: 'error',
      comment: 'Shared packages must not depend on application implementation files.',
      from: { path: '^(?:packages|tooling)/[^/]+/src/' },
      to: { path: '^apps/[^/]+/src/' },
    },
    {
      name: 'no-relative-cross-workspace-source-imports',
      severity: 'error',
      comment: 'Use workspace package exports rather than relative paths across workspaces.',
      from: { path: '^((?:apps|packages|tooling)/[^/]+)/src/' },
      to: {
        path: '^(?:apps|packages|tooling)/[^/]+/src/',
        pathNot: '^$1/',
        dependencyTypes: ['local'],
      },
    },
    {
      name: 'no-relative-cross-feature-api-imports',
      severity: 'error',
      comment: 'Use the reviewed #core/<feature> alias for API feature boundaries.',
      from: { path: '^apps/api/src/core/([^/]+)/' },
      to: {
        path: '^apps/api/src/core/[^/]+/',
        pathNot: '^apps/api/src/core/$1/',
        dependencyTypes: ['local'],
      },
    },
    {
      name: 'no-inward-to-api-interface-imports',
      severity: 'error',
      from: { path: '^apps/api/src/(?:core|common|infra)/' },
      to: { path: '^apps/api/src/interfaces/' },
    },
    {
      name: 'no-cross-audience-api-imports',
      severity: 'error',
      from: { path: '^apps/api/src/interfaces/(public|shared|athlete|trainer|admin)/' },
      to: { path: '^apps/api/src/interfaces/', pathNot: '^apps/api/src/interfaces/$1/' },
    },
    {
      name: 'no-api-interface-private-feature-imports',
      severity: 'error',
      from: { path: '^apps/api/src/interfaces/' },
      to: {
        path: '^apps/api/src/core/',
        pathNot: '^apps/api/src/core/[^/]+/(?:[^/]+\\.module|public-api)\\.[cm]?[jt]s$',
      },
    },
    {
      name: 'no-api-interface-database-imports',
      severity: 'error',
      from: { path: '^apps/api/src/interfaces/' },
      to: { path: '^apps/api/src/infra/database/' },
    },
  ],
  options: {
    // Analyze type-only imports before TypeScript compilation removes them.
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
    // Keep external dependency edges visible; doNotFollow stops traversal of node_modules.
    // Source tests remain in scope: the legacy boundary guard scans them too.
    exclude: {
      path: '(^|/)(?:\\.next|\\.expo|dist|build|coverage|generated)(/|$)',
    },
  },
};
