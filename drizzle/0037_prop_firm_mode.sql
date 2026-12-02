ALTER TABLE "risk_rules" ADD COLUMN "daily_unit" text DEFAULT 'PCT' NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "daily_pct_of" text DEFAULT 'INITIAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "daily_base" text DEFAULT 'EQUITY' NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "max_unit" text DEFAULT 'PCT' NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "target_unit" text DEFAULT 'PCT' NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "count_open" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "block_at" double precision DEFAULT 85 NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "close_at" double precision DEFAULT 95 NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "reset_hour" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "reset_zone" text DEFAULT 'SERVER' NOT NULL;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "risk_rules" ADD COLUMN "day_start_balance" double precision DEFAULT 0 NOT NULL;