import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/infra/database/generated/prisma/client.js';
import { applyFirstAdminMembership } from './admin-membership-bootstrap.js';

async function main() {
  const env = process.env;
  if (
    !env.DATABASE_URL ||
    process.argv.length !== 2 ||
    env.ADMIN_MEMBERSHIP_CONFIRM !== 'APPLY_FIRST_SUPER_ADMIN'
  ) {
    throw new Error('Explicit offline bootstrap confirmation required');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  });
  try {
    const result = await applyFirstAdminMembership(
      prisma,
      {
        userId: env.ADMIN_MEMBERSHIP_BOOTSTRAP_USER_ID ?? '',
        environment: env.ADMIN_MEMBERSHIP_ENVIRONMENT ?? '',
        databaseName: env.ADMIN_MEMBERSHIP_EXPECTED_DATABASE ?? '',
        reviewFingerprint: env.ADMIN_MEMBERSHIP_REVIEW_FINGERPRINT ?? '',
        approvalDigest: env.ADMIN_MEMBERSHIP_APPROVAL_DIGEST ?? '',
        confirmation: env.ADMIN_MEMBERSHIP_CONFIRM,
      },
      env.SUPERADMIN_USER_IDS,
    );
    console.log(JSON.stringify(result));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch(() => {
  console.error(
    'Bootstrap refused or failed; reconcile the target and approved evidence before any retry.',
  );
  process.exitCode = 2;
});
