-- The «Вже вдома» page (owner, 2026-11-30). showcase_since is when an adopted
-- animal was last put on the page; null means it is not there. Derived from the
-- listing's showcase (showcaseAnchorOf), like wait_anchor_at.
ALTER TABLE "animals" ADD COLUMN "showcase_since" timestamp with time zone;--> statement-breakpoint
--
-- Backfill (owner decision 3: animals adopted before this ships are shown).
-- The listing JSONB as well as the column: the JSONB is the state, and every
-- listing write compares it. Idempotent, so it can run again after the deploy
-- to catch adoptions old code wrote in between (runbook, onboarding-a-shelter.md).
UPDATE "animals"
SET "listing" = jsonb_set(
      "listing",
      '{showcase}',
      jsonb_build_object('kind', 'shown', 'since', "listing"->'adoptedAt')
    ),
    "showcase_since" = ("listing"->>'adoptedAt')::timestamptz
WHERE "listing_kind" = 'adopted'
  AND "listing"->'showcase' IS NULL;--> statement-breakpoint
CREATE INDEX "animals_showcase_idx" ON "animals" USING btree ("showcase_since" DESC NULLS LAST,"id") WHERE showcase_since IS NOT NULL;--> statement-breakpoint
ALTER TABLE "animals" ADD CONSTRAINT "animals_showcase_since_check" CHECK ("animals"."showcase_since" IS NULL OR "animals"."listing_kind" = 'adopted');
