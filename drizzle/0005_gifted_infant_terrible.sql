ALTER TABLE "medical_responses" ALTER COLUMN "mcr_form_code" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "medical_responses" ALTER COLUMN "mcr_form_code" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "referrals" ALTER COLUMN "patient_eligibility" DROP DEFAULT;