CREATE TABLE "method_interviews" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"locale" text NOT NULL,
	"transcript" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"result" jsonb,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "methods" text[] DEFAULT '{core}' NOT NULL;--> statement-breakpoint
ALTER TABLE "method_interviews" ADD CONSTRAINT "method_interviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "method_interviews_user" ON "method_interviews" USING btree ("user_id","status");