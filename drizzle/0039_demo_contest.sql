CREATE TABLE "demo_contest_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text,
	"month" text NOT NULL,
	"nick" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_contest_entries" ADD CONSTRAINT "demo_contest_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_contest_entries" ADD CONSTRAINT "demo_contest_entries_account_id_demo_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."demo_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "demo_contest_user_month" ON "demo_contest_entries" USING btree ("user_id","month");--> statement-breakpoint
CREATE INDEX "demo_contest_month" ON "demo_contest_entries" USING btree ("month");