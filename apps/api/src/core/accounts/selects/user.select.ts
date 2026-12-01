import type { Prisma } from '#prisma/client';

/** Safe account fields. No passwordHash or soft-delete metadata. */
export const userSelect = {
  id: true,
  email: true,
  emailVerified: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

/** Full authenticated profile projection, excluding managed avatar keys. */
export const userWithProfileSelect = {
  ...userSelect,
  preferredLocale: true,
  profile: {
    select: {
      name: true,
      firstName: true,
      lastName: true,
      displayName: true,
      avatarUrl: true,
      timezone: true,
      birthday: true,
      heightCm: true,
      weightKg: true,
    },
  },
} satisfies Prisma.UserSelect;

/** Minimum fields needed for a privileged Admin directory; unrelated PII is excluded. */
export const adminUserListSelect = {
  id: true,
  email: true,
  role: true,
  createdAt: true,
  status: true,
} satisfies Prisma.UserSelect;

/** Operator account detail projection; excludes sensitive profile, sessions and credentials. */
export const adminUserDetailSelect = {
  ...adminUserListSelect,
  emailVerified: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

/** Internal only: never return passwordHash in public API responses. */
export const userSelectWithCredentials = {
  ...userSelect,
  passwordHash: true,
} satisfies Prisma.UserSelect;

export const userAvatarKeySelect = {
  profile: { select: { avatarKey: true } },
} satisfies Prisma.UserSelect;

export const profileAvatarOwnerSelect = {
  user: { select: { deletedAt: true, status: true } },
} satisfies Prisma.ProfileSelect;

export const userEmailVerificationSelect = {
  id: true,
  email: true,
  emailVerified: true,
} satisfies Prisma.UserSelect;

/** Dedicated self-service projection: no profile, role, or credentials. */
export const userWorkoutPreferencesSelect = {
  autoRestTimer: true,
  restDurationSeconds: true,
} satisfies Prisma.UserSelect;
