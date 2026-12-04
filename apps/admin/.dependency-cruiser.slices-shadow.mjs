import { clientEntrypointShadow } from '../../tooling/config/client-entrypoint-shadow.mjs';

const config = clientEntrypointShadow('admin', {
  'features/notifications': ['index', 'bell', 'session'],
  'features/users': ['index'],
});

export default config;
