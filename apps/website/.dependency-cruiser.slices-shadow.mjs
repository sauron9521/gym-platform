import { clientEntrypointShadow } from '../../tooling/config/client-entrypoint-shadow.mjs';

const config = clientEntrypointShadow('website', {
  'widgets/analytics': ['index'],
  'widgets/applications': ['index'],
  'widgets/content': ['index'],
  'widgets/home': ['index'],
  'widgets/layout': ['index', 'footer'],
});

export default config;
