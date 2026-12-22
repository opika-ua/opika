-- «Хто ви» (owner, 2026-12-22): the shelter's own organisation kind. Additive, no backfill: NULL
-- is "not chosen yet" (operator-created shelters and applications made before this).
ALTER TABLE "shelters" ADD COLUMN "organisation_kind" text;--> statement-breakpoint
ALTER TABLE "shelters" ADD CONSTRAINT "shelters_organisation_kind_check" CHECK ("shelters"."organisation_kind" IN ('shelter', 'charity_fund', 'public_organisation', 'volunteer_initiative', 'individual_volunteer'));