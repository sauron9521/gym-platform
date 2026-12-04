import type { paths } from '@ovranto/api-client';

export type Account = paths['/v1/users/me']['get']['responses'][200]['content']['application/json'];
