ALTER TABLE "payments" ADD COLUMN "prev_tier" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "prev_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "tier" text;--> statement-breakpoint
-- Every plan sold before the tiers opened everything: those members keep Pro until their access ends.
UPDATE "users" SET "tier" = 'PRO' WHERE "access_until" IS NOT NULL;
