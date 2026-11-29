CREATE TABLE "ambulance_transfers" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"referral_ref_code" text NOT NULL,
	"transfer_status" text DEFAULT 'pending' NOT NULL,
	"non_transfer_reason" text,
	"ambulance_team" text,
	"driver_or_paramedic" text,
	"dispatch_notes" text,
	"dispatched_by" text NOT NULL,
	"dispatched_at_text" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at_text" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "ambulance_transfers_referral_id_unique" UNIQUE("referral_id"),
	CONSTRAINT "ambulance_transfers_referral_ref_code_unique" UNIQUE("referral_ref_code")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"log_key" text NOT NULL,
	"timestamp_text" text NOT NULL,
	"user_id" text NOT NULL,
	"user_name" text NOT NULL,
	"role_id" text NOT NULL,
	"action" text NOT NULL,
	"target_id" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "bed_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"bed_id" integer,
	"request_type" text NOT NULL,
	"status" text NOT NULL,
	"requested_by" text NOT NULL,
	"resolved_by" text,
	"notes" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "beds" (
	"id" serial PRIMARY KEY NOT NULL,
	"bed_key" text NOT NULL,
	"bed_number" text NOT NULL,
	"department_id" integer,
	"ward" text NOT NULL,
	"ward_code" text NOT NULL,
	"bed_category" text NOT NULL,
	"bed_type" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"patient_name" text,
	"referral_ref_code" text,
	"updated_at_text" text NOT NULL,
	CONSTRAINT "beds_bed_key_unique" UNIQUE("bed_key")
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"bed_category" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "departments_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hospitals" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"city" text NOT NULL,
	"is_local" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "hospitals_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "medical_responses" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"template_id" text NOT NULL,
	"template_title" text NOT NULL,
	"mcr_form_code" text DEFAULT 'MCR20290' NOT NULL,
	"decision" text NOT NULL,
	"service_type" text DEFAULT 'قبول سريري' NOT NULL,
	"clinical_notes" text NOT NULL,
	"responded_by" text NOT NULL,
	"responded_at" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"target_role" text NOT NULL,
	"referral_ref_code" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at_text" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "referral_attachments" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"storage_path" text NOT NULL,
	"file_data_base64" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"uploaded_role" text NOT NULL,
	"created_at_text" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "referral_billing" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"drg_code" text,
	"drg_description" text,
	"insurance_code" text,
	"insurance_provider" text,
	"icd_codes_json" jsonb,
	"coded_by" text,
	"coded_at" text,
	"sent_to_physician" boolean DEFAULT false,
	"is_service_purchase" boolean DEFAULT false,
	"service_code" text,
	"service_description" text,
	"medical_justification" text,
	"preferred_provider" text,
	"estimated_days" integer DEFAULT 0,
	"completed_by_physician" boolean DEFAULT false,
	"completed_at" text,
	CONSTRAINT "referral_billing_referral_id_unique" UNIQUE("referral_id")
);
--> statement-breakpoint
CREATE TABLE "referral_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"event_key" text NOT NULL,
	"timestamp_text" text NOT NULL,
	"actor_name" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"details" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "referral_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"referral_id" integer NOT NULL,
	"sender_uid" text NOT NULL,
	"sender_name" text NOT NULL,
	"sender_role" text NOT NULL,
	"specialty_scope" text NOT NULL,
	"message_text" text NOT NULL,
	"created_at_text" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" serial PRIMARY KEY NOT NULL,
	"ref_code" text NOT NULL,
	"direction" text NOT NULL,
	"outbound_type" text,
	"patient_eligibility" text DEFAULT 'eligible' NOT NULL,
	"basic_insurance_json" jsonb,
	"ministerial_number" text,
	"patient_name" text NOT NULL,
	"national_id" text NOT NULL,
	"mrn" text NOT NULL,
	"age" integer DEFAULT 40 NOT NULL,
	"gender" text DEFAULT 'ذكر' NOT NULL,
	"specialty" text NOT NULL,
	"assigned_physician_id" text,
	"assigned_physician_name" text,
	"diagnosis" text NOT NULL,
	"clinical_summary" text NOT NULL,
	"vitals" text NOT NULL,
	"source_hospital" text NOT NULL,
	"target_hospital" text NOT NULL,
	"classification" text NOT NULL,
	"status" text NOT NULL,
	"his_pulled" boolean DEFAULT false NOT NULL,
	"his_notes" text,
	"eligibility_verified" boolean DEFAULT false,
	"policy_expiry_date" text,
	"required_bed_category" text,
	"required_bed_type" text NOT NULL,
	"assigned_bed_id" text,
	"assigned_ward" text,
	"no_bed_reason" text,
	"inbound_clinical_completed" boolean DEFAULT false,
	"inbound_clinical_completion_notes" text,
	"physician_notified_ready" boolean DEFAULT false,
	"closure_reason" text,
	"created_by" text NOT NULL,
	"created_at_text" text NOT NULL,
	"updated_at_text" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "referrals_ref_code_unique" UNIQUE("ref_code")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" text PRIMARY KEY NOT NULL,
	"permissions_json" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "system_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"hospital_name" text NOT NULL,
	"his_endpoint_url" text NOT NULL,
	"his_auto_sync" boolean DEFAULT true NOT NULL,
	"ministerial_prefix" text DEFAULT 'MOH-2026' NOT NULL,
	"life_saving_sla_minutes" integer DEFAULT 15 NOT NULL,
	"emergency_sla_minutes" integer DEFAULT 45 NOT NULL,
	"bed_hold_minutes" integer DEFAULT 90 NOT NULL,
	"strict_insurance_lock" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"full_name" text NOT NULL,
	"username" text NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'doctor' NOT NULL,
	"department" text DEFAULT 'القسم الطبي' NOT NULL,
	"requested_role" text,
	"approval_status" text DEFAULT 'approved' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_active" text DEFAULT 'نشط الآن' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "users_uid_unique" UNIQUE("uid"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "ambulance_transfers" ADD CONSTRAINT "ambulance_transfers_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bed_requests" ADD CONSTRAINT "bed_requests_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bed_requests" ADD CONSTRAINT "bed_requests_bed_id_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."beds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beds" ADD CONSTRAINT "beds_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_responses" ADD CONSTRAINT "medical_responses_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_attachments" ADD CONSTRAINT "referral_attachments_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_billing" ADD CONSTRAINT "referral_billing_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_events" ADD CONSTRAINT "referral_events_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_messages" ADD CONSTRAINT "referral_messages_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;