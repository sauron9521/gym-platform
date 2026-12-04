-- #288 R4b.3: narrowly distinguish a one-time operator bootstrap from normal grants.
BEGIN;
CREATE TABLE "admin_membership_bootstrap_receipts" (
  "user_id" TEXT NOT NULL,
  "slot" INTEGER NOT NULL DEFAULT 1,
  "environment" VARCHAR(64) NOT NULL,
  "database_name" VARCHAR(63) NOT NULL,
  "review_fingerprint" VARCHAR(64) NOT NULL,
  "approval_digest" VARCHAR(64) NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_membership_bootstrap_receipts_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "admin_membership_bootstrap_receipts_slot_check" CHECK ("slot" = 1),
  CONSTRAINT "admin_membership_bootstrap_receipts_evidence_check" CHECK (
    "environment" ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$'
    AND length("database_name") > 0
    AND "review_fingerprint" ~ '^[a-f0-9]{64}$'
    AND "approval_digest" ~ '^[a-f0-9]{64}$'
  )
);
CREATE UNIQUE INDEX "admin_membership_bootstrap_receipts_slot_key" ON "admin_membership_bootstrap_receipts"("slot");
ALTER TABLE "admin_membership_bootstrap_receipts" ADD CONSTRAINT "admin_membership_bootstrap_receipts_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "admin_memberships" ADD COLUMN "bootstrap_receipt_user_id" TEXT;
CREATE UNIQUE INDEX "admin_memberships_bootstrap_receipt_user_id_key" ON "admin_memberships"("bootstrap_receipt_user_id");
ALTER TABLE "admin_memberships" ADD CONSTRAINT "admin_memberships_bootstrap_receipt_user_id_fkey"
  FOREIGN KEY ("bootstrap_receipt_user_id") REFERENCES "admin_membership_bootstrap_receipts"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admin_memberships" DROP CONSTRAINT "admin_memberships_lifecycle_check";
ALTER TABLE "admin_memberships" ADD CONSTRAINT "admin_memberships_lifecycle_check" CHECK (
  (
    ("status" = 'PENDING_REVIEW' AND "role" = 'ADMIN'
      AND "origin" = 'LEGACY_ADMIN_INVENTORY'
      AND "granted_at" IS NULL AND "granted_by_id" IS NULL
      AND "revoked_at" IS NULL AND "revoked_by_id" IS NULL
      AND "bootstrap_receipt_user_id" IS NULL)
    OR
    ("status" IN ('ACTIVE', 'REVOKED') AND "granted_at" IS NOT NULL
      AND (
        ("origin" <> 'OPERATOR_BOOTSTRAP' AND "bootstrap_receipt_user_id" IS NULL
          AND "granted_by_id" IS NOT NULL AND "granted_by_id" <> "user_id")
        OR
        ("origin" = 'OPERATOR_BOOTSTRAP' AND "role" = 'SUPER_ADMIN'
          AND "bootstrap_receipt_user_id" IS NOT NULL
          AND "bootstrap_receipt_user_id" = "user_id" AND "granted_by_id" IS NULL)
      )
      AND (
        ("status" = 'ACTIVE' AND "revoked_at" IS NULL AND "revoked_by_id" IS NULL)
        OR
        ("status" = 'REVOKED' AND "revoked_at" IS NOT NULL AND "revoked_by_id" IS NOT NULL
          AND "revoked_at" >= "granted_at")
      )
    )
  )
);
CREATE FUNCTION "reject_admin_membership_bootstrap_receipt_mutation"() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'admin membership bootstrap receipt is immutable' USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER "admin_membership_bootstrap_receipt_immutable"
  BEFORE UPDATE OR DELETE ON "admin_membership_bootstrap_receipts"
  FOR EACH ROW EXECUTE FUNCTION "reject_admin_membership_bootstrap_receipt_mutation"();
COMMIT;
