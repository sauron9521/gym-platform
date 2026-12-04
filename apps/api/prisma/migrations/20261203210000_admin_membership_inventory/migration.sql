-- #288 R4b: expand-only storage and non-authorizing legacy inventory.
-- Existing role, session, profile, audit and credential rows are untouched.
BEGIN;

CREATE TYPE "AdminStaffRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'MODERATOR');
CREATE TYPE "AdminMembershipStatus" AS ENUM ('PENDING_REVIEW', 'ACTIVE', 'REVOKED');
CREATE TYPE "AdminMembershipOrigin" AS ENUM ('LEGACY_ADMIN_INVENTORY', 'EXPLICIT_ASSIGNMENT');

CREATE TABLE "admin_memberships" (
  "user_id" TEXT NOT NULL,
  "role" "AdminStaffRole" NOT NULL DEFAULT 'ADMIN',
  "status" "AdminMembershipStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "origin" "AdminMembershipOrigin" NOT NULL,
  "granted_at" TIMESTAMPTZ(3),
  "granted_by_id" TEXT,
  "revoked_at" TIMESTAMPTZ(3),
  "revoked_by_id" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "admin_memberships_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "admin_memberships_lifecycle_check" CHECK (
    ("status" = 'PENDING_REVIEW' AND "role" = 'ADMIN'
      AND "origin" = 'LEGACY_ADMIN_INVENTORY'
      AND "granted_at" IS NULL AND "granted_by_id" IS NULL
      AND "revoked_at" IS NULL AND "revoked_by_id" IS NULL)
    OR
    ("status" = 'ACTIVE'
      AND "granted_at" IS NOT NULL AND "granted_by_id" IS NOT NULL
      AND "granted_by_id" <> "user_id"
      AND "revoked_at" IS NULL AND "revoked_by_id" IS NULL)
    OR
    ("status" = 'REVOKED'
      AND "granted_at" IS NOT NULL AND "granted_by_id" IS NOT NULL
      AND "granted_by_id" <> "user_id"
      AND "revoked_at" IS NOT NULL AND "revoked_by_id" IS NOT NULL
      AND "revoked_at" >= "granted_at")
  )
);

CREATE INDEX "admin_memberships_status_role_idx" ON "admin_memberships"("status", "role");
CREATE INDEX "admin_memberships_granted_by_id_idx" ON "admin_memberships"("granted_by_id");
CREATE INDEX "admin_memberships_revoked_by_id_idx" ON "admin_memberships"("revoked_by_id");

ALTER TABLE "admin_memberships" ADD CONSTRAINT "admin_memberships_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admin_memberships" ADD CONSTRAINT "admin_memberships_granted_by_id_fkey"
  FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admin_memberships" ADD CONSTRAINT "admin_memberships_revoked_by_id_fkey"
  FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Inventory non-deleted legacy Admin identities, including suspended accounts,
-- without asserting a current grant, inventing an actor, or promoting operators.
-- The environment allowlist cannot be verified in database migration SQL.
INSERT INTO "admin_memberships" ("user_id", "role", "status", "origin", "updated_at")
SELECT "id", 'ADMIN', 'PENDING_REVIEW', 'LEGACY_ADMIN_INVENTORY', CURRENT_TIMESTAMP
FROM "users"
WHERE "role" = 'ADMIN' AND "deleted_at" IS NULL
ON CONFLICT ("user_id") DO NOTHING;

COMMIT;
