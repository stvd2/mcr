ALTER TABLE "ambulance_transfers" ALTER COLUMN "transfer_status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "beds" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "hospitals" ALTER COLUMN "is_local" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "system_settings" ALTER COLUMN "life_saving_sla_minutes" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "system_settings" ALTER COLUMN "emergency_sla_minutes" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "system_settings" ALTER COLUMN "bed_hold_minutes" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "system_settings" ALTER COLUMN "strict_insurance_lock" DROP DEFAULT;