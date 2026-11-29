-- Security hardening for the Firebase-authenticated Express backend.
-- The browser must not access these tables directly through Supabase's anon/authenticated roles.
-- Express authenticates Firebase ID tokens and enforces role/permission checks before using
-- the server-side PostgreSQL connection. RLS therefore starts in default-deny mode here.

ALTER TABLE "ambulance_transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bed_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "beds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "departments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hospitals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medical_responses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referral_attachments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referral_billing" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referral_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referral_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referrals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "system_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;

-- No anon/authenticated policies are intentionally created. With RLS enabled and no
-- matching policy, direct PostgREST access is denied. The backend connection uses the
-- server-side database role and remains responsible for Firebase role authorization.

CREATE INDEX IF NOT EXISTS "bed_requests_bed_id_idx"
  ON "bed_requests" ("bed_id");
CREATE INDEX IF NOT EXISTS "bed_requests_referral_id_idx"
  ON "bed_requests" ("referral_id");
CREATE INDEX IF NOT EXISTS "beds_department_id_idx"
  ON "beds" ("department_id");
CREATE INDEX IF NOT EXISTS "medical_responses_referral_id_idx"
  ON "medical_responses" ("referral_id");
CREATE INDEX IF NOT EXISTS "referral_attachments_referral_id_idx"
  ON "referral_attachments" ("referral_id");
CREATE INDEX IF NOT EXISTS "referral_events_referral_id_idx"
  ON "referral_events" ("referral_id");
CREATE INDEX IF NOT EXISTS "referral_messages_referral_id_idx"
  ON "referral_messages" ("referral_id");
