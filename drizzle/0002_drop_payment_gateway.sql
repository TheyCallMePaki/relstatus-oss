CREATE TYPE "public"."payment_method" AS ENUM('card_to_card', 'bank_gateway', 'zarinpal');--> statement-breakpoint
ALTER TYPE "public"."payment_status" ADD VALUE 'rejected';--> statement-breakpoint
CREATE INDEX "payment_status_idx" ON "payments" USING btree ("status");--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "gateway";