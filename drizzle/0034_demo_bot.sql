CREATE SEQUENCE IF NOT EXISTS "demo_account_number_seq" START WITH 104527;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "number" integer DEFAULT nextval('demo_account_number_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_on" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_risk_pct" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_peak" double precision;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_guard" text;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_guard_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_status" text;--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD COLUMN "bot_status_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_orders" ADD COLUMN "source" text DEFAULT 'MANUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "demo_orders" ADD COLUMN "bot_order_id" bigint;--> statement-breakpoint
ALTER TABLE "demo_orders" ADD COLUMN "rule" text;--> statement-breakpoint
ALTER TABLE "demo_orders" ADD COLUMN "exit_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "demo_accounts_bot" ON "demo_accounts" USING btree ("bot_on");--> statement-breakpoint
CREATE UNIQUE INDEX "demo_orders_bot_once" ON "demo_orders" USING btree ("account_id","bot_order_id");--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD CONSTRAINT "demo_accounts_number_unique" UNIQUE("number");