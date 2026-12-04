import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/infra/database/generated/prisma/client.js';
import { readAdminMembershipReconciliation } from './admin-membership-reconciliation.js';

// No implicit dotenv loading, no apply mode, no network listener or startup hook.
// The caller must explicitly supply the intended environment and database.
async function main() {
  const url = process.env.DATABASE_URL;
  const expected = process.env.ADMIN_MEMBERSHIP_EXPECTED_DATABASE;
  if (!url || !expected || process.argv.length !== 2) {
    console.error(
      'Read-only reconciliation requires DATABASE_URL and ADMIN_MEMBERSHIP_EXPECTED_DATABASE; no arguments accepted.',
    );
    process.exitCode = 2;
    return;
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const report = await readAdminMembershipReconciliation(
      prisma,
      expected,
      process.env.SUPERADMIN_USER_IDS,
    );
    // Contains account IDs: use only an access-controlled operator terminal.
    // Never log the database URL, credentials, email or raw configuration.
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.reviewState === 'BLOCKED' ? 2 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error(
    'Admin membership review failed; verify the explicit database target and migration state.',
  );
  process.exitCode = 2;
});
