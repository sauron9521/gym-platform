import { clientEntrypointShadow } from '../../tooling/config/client-entrypoint-shadow.mjs';

const base = clientEntrypointShadow('mobile', {
  'features/auth': ['index', 'capabilities', 'lifecycle', 'sign-in'],
  'features/profile': ['index', 'edit', 'schema', 'locale-picker', 'locale-sync'],
});

export function mobileAuthProfileShadow(platform) {
  const web = platform === 'web';
  const suffixes = ['.ts', '.tsx', '.js', '.jsx', '.json', '.mjs', '.cjs'];
  return {
    ...base,
    options: {
      ...base.options,
      enhancedResolveOptions: {
        exportsFields: ['exports'],
        conditionNames: web
          ? ['import', 'browser', 'default']
          : ['import', 'require', 'react-native', 'default'],
        aliasFields: web ? ['browser'] : [],
        extensions: suffixes.flatMap((ext) => ['.' + platform + ext, ext]),
      },
    },
  };
}

export default mobileAuthProfileShadow('native');
