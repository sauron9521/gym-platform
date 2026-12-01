import type { Prisma } from '#prisma/client';

import type { UpdateMyProfileDto } from '../dto/update-my-profile.dto.js';
import type { UserMeResponse, UserWithProfilePayload } from '../types/user-payload.types.js';

/** Keep PATCH legacy name/displayName semantics unchanged. */
export function mapProfileUpdateInput(
  input: UpdateMyProfileDto,
): Prisma.ProfileCreateWithoutUserInput {
  const displayName = input.displayName !== undefined ? input.displayName : input.name;

  return {
    name: displayName,
    displayName,
    firstName: input.firstName,
    lastName: input.lastName,
    avatarUrl: input.avatarUrl,
    timezone: input.timezone,
    birthday:
      typeof input.birthday === 'string'
        ? new Date(`${input.birthday}T00:00:00.000Z`)
        : input.birthday,
    heightCm: input.height,
    weightKg: input.weight,
  };
}

/** Stable public API: date-only birthday, JSON number weight, nullable profile. */
export function mapUserWithProfile(user: UserWithProfilePayload): UserMeResponse {
  const { profile, ...account } = user;
  if (!profile) return { ...account, profile: null };

  // Map explicitly at the transport boundary; Prisma unit-qualified names
  // must not leak into the existing HTTP profile contract.
  const { heightCm, weightKg, birthday, ...publicFields } = profile;
  return {
    ...account,
    profile: {
      ...publicFields,
      birthday: birthday ? birthday.toISOString().slice(0, 10) : null,
      height: heightCm,
      weight: weightKg === null ? null : Number(weightKg),
    },
  };
}
