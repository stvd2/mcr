ALTER TABLE "referrals" ALTER COLUMN "age" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "referrals" ALTER COLUMN "gender" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "system_settings" ALTER COLUMN "his_auto_sync" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "system_settings" ALTER COLUMN "ministerial_prefix" DROP DEFAULT;
