ALTER TABLE "medical_responses" ALTER COLUMN "service_type" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "referral_billing" ALTER COLUMN "estimated_days" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "department" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "approval_status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "active" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "last_active" DROP DEFAULT;