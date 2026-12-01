import athlete from '../../apps/athlete/.dependency-cruiser.features-shadow.mjs';
import trainer from '../../apps/trainer/.dependency-cruiser.slices-shadow.mjs';
import admin from '../../apps/admin/.dependency-cruiser.slices-shadow.mjs';
import website from '../../apps/website/.dependency-cruiser.slices-shadow.mjs';
import { mobileSlicesShadow } from '../../apps/mobile/.dependency-cruiser.slices-shadow.mjs';
import { clientEntrypointShadow } from './client-entrypoint-shadow.mjs';

// The cumulative shadow profiles remain the source of the reviewed public surfaces.
// The gate promotes the exact same path predicates; old focused fixtures stay usable.
const athleteWidgets = clientEntrypointShadow('athlete', {
  'widgets/athlete-shell': ['index'],
  'widgets/dashboard': ['index'],
  'widgets/home': ['index'],
});
const webProfiles = { athlete, trainer, admin, website };
export const clientProfiles = [
  ...Object.keys(webProfiles).flatMap((app) =>
    ['server', 'browser'].map((runtime) => ({ app, runtime })),
  ),
  { app: 'mobile', runtime: 'native' },
  { app: 'mobile', runtime: 'web' },
];

// i18n is an app-local technical layer, alongside shared. Route-root framework
// files are not slices. Pages/views/screens share a rank, not a global barrel.
const layers = [
  ['shared', 'i18n'],
  ['entities'],
  ['features'],
  ['widgets'],
  ['views', 'pages', 'screens'],
  ['app'],
];

export function clientBoundaryConfig(app, runtime) {
  if (!clientProfiles.some((profile) => profile.app === app && profile.runtime === runtime)) {
    throw new Error('Unknown client profile: ' + app + '/' + runtime);
  }
  const base = app === 'mobile' ? mobileSlicesShadow(runtime) : webProfiles[app];
  const source = '^apps/' + app + '/src/';
  const publicRules = [
    ...base.forbidden.filter(({ name }) => name.endsWith('-public-entrypoint')),
    ...(app === 'athlete'
      ? athleteWidgets.forbidden.filter(({ name }) => name.endsWith('-public-entrypoint'))
      : []),
  ];
  const required = publicRules.map((rule) => ({ ...rule, severity: 'error' }));
  const ownEntrypoints = publicRules.map(({ name, to }) => ({
    name: name.replace('-public-entrypoint', '-no-own-entrypoint'),
    severity: 'error',
    from: { path: to.path, pathNot: to.pathNot },
    to: { path: to.pathNot },
  }));
  const directional = layers.slice(0, -1).map((layer, rank) => ({
    name: app + '-no-upward-' + layer[0],
    severity: 'error',
    from: { path: source + '(?:' + layer.join('|') + ')/' },
    to: {
      path:
        source +
        '(?:' +
        layers
          .slice(rank + 1)
          .flat()
          .join('|') +
        ')/',
    },
  }));
  return {
    ...base,
    forbidden: [
      ...base.forbidden.filter(({ name }) => !name.endsWith('-public-entrypoint')),
      ...required,
      ...ownEntrypoints,
      ...directional,
      {
        name: app + '-no-unresolved-source-imports',
        severity: 'error',
        from: { path: source },
        to: { couldNotResolve: true },
      },
      {
        name: app + '-no-circular-source-imports',
        severity: 'error',
        from: { path: source },
        to: { path: source, circular: true },
      },
    ],
    options: {
      ...base.options,
      ...(runtime === 'browser'
        ? {
            enhancedResolveOptions: {
              exportsFields: ['exports'],
              conditionNames: ['import', 'browser', 'default'],
              aliasFields: ['browser'],
            },
          }
        : {}),
    },
  };
}
