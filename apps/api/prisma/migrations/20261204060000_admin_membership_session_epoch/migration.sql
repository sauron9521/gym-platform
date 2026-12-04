-- #288 R4d.2b: additive, opaque per-membership credential epoch.
-- Existing memberships receive independent epochs. No session or grant is changed.
BEGIN;
ALTER TABLE "admin_memberships"
  ADD COLUMN "session_epoch" UUID NOT NULL DEFAULT gen_random_uuid();

-- Rotate on every UPDATE (including raw SQL and same-role re-grants).
-- A replacement row must never reuse an explicitly supplied old epoch.
CREATE FUNCTION "rotate_admin_membership_session_epoch"() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  NEW."session_epoch" := gen_random_uuid();
  RETURN NEW;
END;
$$;
CREATE TRIGGER "admin_membership_session_epoch_rotation"
  BEFORE INSERT OR UPDATE ON "admin_memberships"
  FOR EACH ROW EXECUTE FUNCTION "rotate_admin_membership_session_epoch"();
COMMIT;
