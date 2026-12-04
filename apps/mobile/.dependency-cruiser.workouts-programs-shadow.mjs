import { clientEntrypointShadow } from '../../tooling/config/client-entrypoint-shadow.mjs';
import { mobileAuthProfileShadow } from './.dependency-cruiser.auth-profile-shadow.mjs';

const adopted = clientEntrypointShadow('mobile', {
  'features/workouts': [
    'index',
    'create',
    'create-schema',
    'details',
    'edit',
    'title-policy',
    'presentation',
    'calendar',
    'draft-lifecycle',
    'draft-contract',
    'draft-submission',
    'timer',
    'timer-view',
    'keep-awake',
    'previous-sets',
    'previous-set-query',
    'set-row',
    'active-card',
  ],
  'features/programs': ['index', 'pagination'],
});

export function mobileWorkoutsProgramsShadow(platform) {
  const base = mobileAuthProfileShadow(platform);
  return {
    ...base,
    forbidden: [
      ...base.forbidden,
      ...adopted.forbidden.filter(({ name }) => name.startsWith('mobile-features-')),
    ],
  };
}

export default mobileWorkoutsProgramsShadow('native');
