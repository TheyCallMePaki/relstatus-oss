ALTER TABLE "payments" ADD COLUMN "method" "payment_method" NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "proof_reference" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "proof_photo_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "reviewed_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "rejection_reason" text;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_proof_reference_unique" UNIQUE("proof_reference");