# Decision history (moved out of CLAUDE.md)

Moved verbatim from CLAUDE.md in DS PR 5. Settled decisions (M1, M4, gallery contract) and the obligations the contract cannot express: do not re-ask, and carry the obligations into any work in those areas. Not loaded by default.

## Decisions made during M1 scoping (settled - don't re-ask)

1. **Contract layer: oRPC, on the stable 1.x line** (not the 2.0 beta).
   Matches the contract-first principle natively; keep every procedure
   definition in `packages/contracts` as a thin declarative object so a
   future 1.x→2.0 migration stays a one-package job. tRPC v11 remains the
   documented fallback if oRPC 1.x causes real friction.
2. **Shelter location: the city only, before and after a reveal.** Public
   views carry the city and nothing finer (no district, no coordinates).
   `Shelter.exactAddress` exists on the domain object but never leaves the
   server for adopters: not in `PublicShelterSchema`, not in the
   `ContactReveal` views. A reveal discloses contact channels only; the
   meeting place is agreed with the shelter in correspondence.
   **Revised 2026-10-15 (Oleksii, inbox EM-D1).**
3. **Size buckets: 3-tier** - `small` / `medium` / `large`. Weight is
   **never stored**, only the bucket. `SIZE_BUCKET_WEIGHT_HINTS_KG`
   (<10kg / 10-25kg / 25kg+) exists purely as guidance for whoever fills in
   the listing. _(Superseded the earlier 4-tier `giant` variant - that tier
   is gone, deliberately, not by oversight.)_
   **Override 2026-10-30 (Oleksii):** the hints are now per species, so
   cats do not all land in `small`. Dogs keep <10 / 10-25 / 25+ kg; cats are
   <3 / 3-5 / 5+ kg. Labels and the stored bucket are unchanged (no
   migration, no contract change). This replaces "one weight scale for dogs
   and cats", here and in decision 8.
4. **Age buckets:** 4-tier, Petfinder-style - `baby` (<1yr) / `young`
   (1-3yr) / `adult` (3-8yr) / `senior` (8yr+). **The bucket is derived, not
   stored.** `Animal.age` holds an `AgeEstimate` (a birth date, or a bucket
   declared at a known time) and `ageBucketOf(estimate, now)` computes the
   bucket at read time, so a puppy listed in March is not still advertised
   as a puppy in December.

## Decisions settled during the M1 build (also don't re-ask)

5. **Verification FSM edges.** 5 states × 6 events = 30 pairs, all asserted.
   Open: `pending → rejected` (a rejection always has a moderator behind it;
   requiring a formal review first on spam models a click, not a lifecycle)
   and `suspended → rejected` (otherwise `suspended` means both "paused, may
   return" and "banned"). Closed: `under_review → suspended` (nothing to
   suspend - it isn't in the feed) and `verified → under_review` (it would
   drop a shelter from the feed with no record it was ever verified, which is
   what `priorStatus` exists to prevent). Periodic re-verification, when
   needed, is a **new `re_review` state** carrying its prior status - not an
   overload of `under_review`.
5a. **Listing before verification is beside the FSM** (owner, 2026-11-04). The operator's
   permission is its own column (`shelters.early_listing_since`) and a pure module
   (`early-listing.ts`), not a state or an event: allow and revoke are audited operator
   toggles, so the 5 x 6 table above is unchanged. Expiry is a read-time comparison against
   `now` (strict: hidden from `since + 60 days`), SQL and domain share one cutoff and a parity
   test holds them together. The one repo invariant: a verification change clears the column
   except a move that stays in `pending`/`under_review` (`start_review`, an evidence add).
   Allowances are counted from history (`early_listing_allowed`), at most two. Owner-accepted:
   allows made before a reject and resubmit still count; resubmitting does not reset the cap
   (pinned in `early-listing.test.ts`).
6. **`VerificationEvidence` is a list of discriminated items**, not a fixed
   record, because what a shelter can produce depends on its legal form. The
   requirement rule therefore lives in `DEFAULT_VERIFICATION_POLICY` as a
   pure predicate. An **unregistered volunteer group can reach `verified`**,
   substituting a moderator site visit plus two independent references for
   the registration and banking records a registered entity supplies.
   ⚠ Those thresholds are my proposal, not your specification - the shape is
   settled, the numbers are yours to change.
   2026-11-10, owner decision, new minimums: registered NGO or sole proprietor = 1 EDRPOU + 1
   `site_visit` (video call); unregistered initiative = 1 `site_visit` + 1 reference.
   2026-11-19, owner decision, open sources ((a′)): an operator's `open_sources_review` (pages
   checked, optional reviews, a note, the day, the checking operator, and `registry` – the ЄДР
   code, name and address – or null) stands in for the video call for every form. The policy line
   became a discriminated union (`rule: "kind" | "any_of" | "registry_entry"`), and so did
   `EvidenceGap` and the `EVIDENCE_INSUFFICIENT` data. Registered NGO or ФОП = `registry_entry`
   (an `edrpou_registration`, or an open-sources check whose `registry` is filled: never weaker
   than a registration) + any-of(`site_visit`, `open_sources_review`); unregistered initiative =
   any-of(`site_visit`, `open_sources_review`) + 1 reference. No form needs the call
   unconditionally; (a′) is approval's rule only. Early listing needs any one of open sources (registry
   part or not), a call or a reference, for any form. `approvalGaps` asks for the verified data before any evidence.
   2026-11-24, owner decision (initiative gate, D1-D5): per form, on `legal_entity.kind` (no new column).
   No form is `legal_form`; a registered NGO or ФОП needs an address (`exact_address`); an unregistered
   initiative records its premises, an address or foster homes (`premises`: the `ShelterPremises` union,
   column `shelters.premises`, 0033). Foster homes are an initiative's only and store no address; leaving
   the initiative form while in them is `PREMISES_NEEDS_ADDRESS`; recorded premises of either kind lock
   the shelter's own city change.
   2026-11-24, owner decision (initiative ongoing work), verbatim: "Initiative ongoing-work rule: types
   approved. D1 yes, D2 yes (as listed), D3 yes (12 months). Copy rows 1–10 approved as written. Build it;
   separate reviewer for the privacy text." Unregistered initiative = any-of(`site_visit`,
   `open_sources_review`) + any-of(`reference_contact`, `ongoing_work_record`). An `ongoing_work_record`
   holds documents (`vet_receipt | food_purchase | transport | other`, D2), each a `YearMonth` and an
   issuer, from at least two different months, plus operator-only notes, `checkedAt` (the recording)
   and `checkedBy`; no month in the future and none more than 12 months back (D3; the month exactly 12
   back is accepted), checked at write with `now` as a parameter (`ongoingWorkProblemOf`). Documents
   are never stored or uploaded. Early listing accepts a record too (D1). Registered forms are
   unchanged. No migration: evidence lives in the verification JSONB.
   2026-12-23, owner decision («Ок на варіант A»; extended to initiatives the same day): since
   2026-12-23 a registered organisation is verified either on open sources the operator has reviewed
   (one click in the queue) or on its ЄДР entry together with a call. The form is recorded; the name,
   ЄДРПОУ, date and address are optional and written in S4. An initiative, too, is verified on an
   operator's open-sources check in one click; a reference (or an ongoing-work record) and a call only
   when that falls short. Registered NGO or ФОП = any-of(`open_sources_review`, `edrpou_registration`) +
   any-of(`site_visit`, `open_sources_review`); unregistered initiative = any-of(`site_visit`,
   `open_sources_review`) + any-of(`open_sources_review`, `reference_contact`, `ongoing_work_record`).
   One `open_sources_review`, `registry` null or not, satisfies every form; a registration alone or a
   call alone does not. `registry_entry` stays in the rule union, unused, so stored gap data keeps its
   shape. `approvalGaps` asks only for the form (`legal_form`); `exact_address` and `premises` stay in
   the gap list, unused. Migration 0036 drops the premises clause from
   `shelters_verified_has_verified_data` (a verified shelter needs only its legal entity). The stored
   `ShelterLegalEntitySchema` takes `legalName`, `edrpou`, `registeredAt` and `contactPersonName` as
   null; S2, the S4 editor and onboarding keep the full input (`ShelterLegalEntityInputSchema`). The
   queue's `acceptAndVerify` takes only `legalForm` and records the form alone plus one open-sources
   check on the application's `public_link`. A donation link is never approved without a holder name
   on file (`holderNameOf`; `LEGAL_NAME_MISSING`, one code for both forms). The shelter's own city is
   locked by status (verified, paused, suspended), and still by recorded premises before approval.
   2026-11-24, owner decision, verbatim: "#573 D3: (a), age counted when the record is made." A
   record's months are checked when it is recorded or edited, never again against a later `now`: on
   resubmit, a record sent back unchanged keeps its `checkedAt` (`withEvidenceOnFile`) and every record
   is checked at its own `checkedAt` once the carry-over is done (`ongoingWorkRefusalOf`); approval
   never checks months. The guard is that write-path check, not the stored schema: `EvidenceItemSchema`
   (its two-months refinement, its issuer cap, the input's) never runs before a write; it runs only as
   the output check of the operator's registry and history views, after the write has landed
   (`RegistryShelterViewSchema` through `ShelterSchema.verification`, and `HistoryEntryViewSchema`
   through `VerificationEventSchema`, both in `packages/contracts/src/kabinet/views.ts`; the
   procedures' `.output(...)` in `procedures.ts` beside it).
7. **`RejectionReason` and `SuspensionReason` are separate code lists**
   (+ optional free-text note). A shelter is rejected for reasons about its
   application and suspended for reasons about its conduct; one merged enum
   would be mostly invalid in either context.
8. **Species stays closed at `dog | cat`.** Adding a literal later is a
   compiler-guided edit; an open `other` variant would make the feed filter
   permanently unenumerable and break the weight hints, which describe dogs
   and cats.
9. **`swipes.record` and `animals.reveal` stay separate.** Swipes are
   best-effort and batchable; a reveal is transactional, idempotent and
   append-only, and is the Phase 2 reward-ledger event. **Revised 2026-11-20
   (owner, privacy policy D2, verbatim): "90 days. Small PR: delete reveals
   (and orphaned adopters rows) older than 90 days in the 6-hourly cron".**
   A reveal is still never updated, but it is no longer kept indefinitely:
   the clean-up cron deletes it 90 days after `revealed_at`
   (`REVEAL_RETENTION_DAYS`, `revealRepo.deleteExpired`), then the adopter it
   alone kept. A Phase 2 ledger needing longer is a new decision.
10. **Feed ordering: keyset on `(last_confirmed_at DESC, id)`**, with
    `scoreAnimal` re-ranking within the fetched page. No materialised score
    column, so no recompute job as freshness decays and no backfill when the
    weights are tuned. The accepted cost: de-ranking stale listings is a
    within-page effect, not a global ordering. **M2 implemented this** on
    `lastUpdatedAt`. **Revised 2026-10-07 (H2-3, Oleksii's answer in
    `docs/decisions-inbox.md`):** the key, freshness
    itself and the gallery's `freshest` sort all moved to `last_confirmed_at`
    (`listing.confirmedAt`, set at publish and by «Ще шукає»). `lastUpdatedAt`
    is edit time, and once shelters can edit, a typo fix must not make an old
    card read as fresh or jump the queue. Backfilled from `last_updated_at`
    (H2-14), never from `created_at`, because a listing's creation is not a
    confirmation.
11. **Coordinate fuzzing: 1 km, one global policy.** `fuzzCoordinates` is
    deterministic on the shelter id - a per-request offset would let an
    observer average repeated samples back to the true position.
12. **`pick`, never `omit`, decided here first** - for `Shelter`
    specifically, where what's withheld is the exact address. Generalised
    into a standing rule in `docs/standing-constraints.md`; this entry
    just records that M1 is where and why it started.

## Decisions settled during M4 (also don't re-ask)

13. **Anonymous device session is hand-rolled, not Better Auth.** Better Auth's
    value is the `organization` plugin for shelter accounts at M8; the anonymous
    session is a simpler primitive. Token: ≥256 bits from `crypto.randomBytes`,
    hex-encoded. Storage: SHA-256 hash of the token (never the token itself).
    Lookup: timing-safe comparison. Cookie: `__Host-session` in production
    (falls back to `session` in dev, where HTTPS is unavailable). Behaviour:
    get-or-reject, never get-or-create. Expiry: absolute (30 days) AND idle
    (7 days). The domain's `AdopterIdentity.anonymous.deviceSessionId` stores
    the hash, not the token. Better Auth is deferred to M8, where it replaces
    the anonymous session for adopters who upgrade to a real account and provides
    the organization plugin for shelters.
14. **Rate limiting is split.** Generic per-IP: in-memory sliding window behind
    a `RateLimiter` interface (acknowledged per-instance in serverless; the
    interface is stable for a Redis/KV swap). Reveal limit: Postgres-persisted,
    30 per 24h, counted from the existing `reveals` table - no new table needed,
    survives cold starts. **Correction, 2026-09-10:** the 30 counts *distinct
    shelters revealed*, not reveal rows - `reveals.shelter_id` was already on
    the row (decision unchanged), so no migration; the check gained a second
    query (a free-re-reveal existence check ahead of the distinct-count one).
    Contacts are scrapeable per shelter, not per animal; re-revealing a
    shelter already seen in the window is free, and does not consume a unit.
    See `apps/web/src/api/reveal-rate-limit.ts`'s own doc comment for the full
    reasoning and its connection to the deck's gesture-parity decision.
15. **Cursor is HMAC-signed.** `CURSOR_HMAC_SECRET` env var (separate from
    `LOCATION_HMAC_SECRET`). Payload carries a `kind` tag (`feed` / `reveal`)
    and `filtersFingerprint(filters)`; verification is timing-safe. Prevents
    cross-list and cross-filter cursor reuse.

## Decisions settled during gallery contract reconciliation (also don't re-ask)

Full reasoning for all five: `docs/gallery-contract-decisions.md`. Implemented in
Phase E (`docs/build-plan.md`), not yet built as of this entry.

16. **`AnimalListingState`'s `reserved` variant gains `publishedAt`, alongside its
    existing `since`.** Same shape as decision #5's `suspended` carrying
    `priorStatus`, for the same reason: without it, `reserved` means both "just
    became unavailable" and "has waited the longest of anyone on the page,"
    and a sort named longest-waiting needs the second meaning, not the first.
    Reserved animals stay in the feed deliberately (reservations fall through),
    so the one that's waited longest and is provisionally spoken for is exactly
    the one that should stay visible. Requires a backfill across the 320 seeded
    rows - a domain type change, not a pure addition.
17. **Gallery pagination is OFFSET, by name and in writing an exception to
    "keyset, never OFFSET."** `docs/standing-constraints.md`'s Code section
    carries the guard; this entry just confirms it's not an oversight. Bounded
    at 2,000 matching rows per filter combination - chosen because past that
    depth numbered pagination stops being sensible UI, not because Postgres
    needs protecting from the row-skip.

## Obligations the contract cannot express - carry these into M2/M4

Each is something the type system genuinely cannot enforce, so it has to
live in a checklist rather than in a schema:

- **Every handler goes through `implement(contract)`** (the standing
  rule; see `docs/standing-constraints.md`). Mechanism: oRPC validates
  outputs at runtime and returns the _stripped_ object - verified in
  `@orpc/server@1.14.14` - but only when a schema is attached. A handler
  on the plain `os` builder with no `.output()` returns whatever the
  handler produced, and the `pick`-based leak protection evaporates.
  `apps/web/src/api/handlers-implement-contract.test.ts` is the test that
  makes this a build failure rather than a checklist item: it walks the
  router tree and asserts every served procedure's output schema is the
  contract's own schema instance, not merely present.
- **The session cookie is server-minted only**: ≥128 bits from a CSPRNG,
  HttpOnly + Secure + SameSite=Lax. Session _validation_ is get-or-reject:
  an unknown token is `{ ok: false }`, never a new session.
  `session.bootstrap` is the sole endpoint that mints - when validation
  rejects (stale cookie, first visit), it creates a fresh adopter + session.
  This is safe because tokens are 256-bit random (no client-supplied value
  to collide on), but it means bootstrap MUST sit behind per-IP rate
  limiting - without it, unauthenticated callers can create unbounded
  adopter rows.
- **Sign the cursor and bind it to the filters.** Payload carries a kind
  tag (`feed` / `reveal`) and `filtersFingerprint(filters)`; a mismatch is
  `INVALID_CURSOR`. The branded type is a convenience for honest callers
  and provides nothing at a trust boundary.
- **Clamp `swipes.record`'s `at`** to `[now - maxOfflineWindow, now]`.
- **Never construct a `PublicLocation` by hand** - `publicLocationOf`
  (for shelters, always `fuzzed_address` precision) and
  `animalPublicLocationOf` (for fostered animals, always `city`
  precision) are the only sanctioned paths. `PublicLocation` is a
  discriminated union on `precision`: `fuzzed_address` carries
  `FuzzedCoordinates`, `city` carries no coordinates at all. Both stay
  server-side: public responses, the reveal's included, carry the city
  only (`PublicCityLocationViewSchema`). The `LocationPrivacyPolicy.digest`
  must be an HMAC over a server-held key; `insecureUnkeyedDigest` is for
  tests and seed data.
- **Keep evidence documents out of the public image bucket.** Animal
  photo keys are public; `documentKey` on verification evidence is the
  same kind of value pointing at shelter registration paperwork.
- **Store `age_anchor_at`** (from `ageAnchorOf`) as the indexed column and
  filter with `ageAnchorRange`, rather than storing the age union.
- **Store `wait_anchor_at`** (from `waitAnchorOf`) as the indexed column,
  nullable, the same pattern as `age_anchor_at` above. Never sort "longest
  waiting" on `last_updated_at` (edit time, not availability time) or on
  `reserved.since` (reservation start, not original publish - `reserved`
  carries `publishedAt` forward precisely so the two don't collide). Two
  partial indexes, not one - `animals_wait_anchor_idx` (unfiltered) and
  `animals_wait_anchor_filtered_idx` (filtered) - see
  `docs/gallery-contract-decisions.md` §2 for why one index can't serve
  both cases.
- **`city_id` on animals** is the city the animal is discoverable in.
  For animals at their shelter it mirrors the shelter's city
  (denormalised); for fostered animals it is the foster city - a
  first-class property, not a projection. `Animal.publicLocation`
  (nullable) is `city`-precision when set (city + district, no
  coordinates); when null the animal is at the shelter and inherits the
  shelter's `fuzzed_address`-precision public location. Put equality
  columns before the ordering tuple in the feed index.

## Still open in M1

- The evidence item list and the two reason code lists are proposals, not
  specifications (see 6 and 7 above). The **shapes** are settled; changing a
  code or a threshold is a one-line edit plus a test.
- `Money` is deliberately unattached to any entity. Adding
  `Animal.adoptionFee` would invite recording exactly the "symbolic fee" the
  EU enforcement guidance flags, so it waits for a real requirement.

## Paused shelter pages (owner, 2026-11-04)

- Two facts, not one: "listed" (`FEED_VISIBLE_VERIFICATION_STATUSES`, SQL, gallery) and "reachable" (`REACHABLE_VERIFICATION_STATUSES`, pages). A paused shelter is reachable, not listed. The reachable constant is never used in SQL; gallery, search, counts, neighbours and sitemap predicates are unchanged (pinned in `gallery-repo.test.ts`).
- `shelterAvailabilityOf` is the one projection: verified is open, paused is the closed reason code, every other status (a suspension made mid-pause included) is `null` and reads as 404, so a suspension is never told apart from an unknown id.
- Public view carries the reason code only: no note, actor or date. `other` shows no reason line. Donation link stays on the paused shelter page.
- An animal published during a pause (`everServedAt` null) stays 404 on its page, in the reveal (SHELTER_NOT_VISIBLE, not SHELTER_PAUSED) and in the saved list (unavailable, no name).
- `animals.reveal` on a paused shelter: typed `SHELTER_PAUSED` (409), checked before the idempotent branch and the kabinet-viewer branch. Suspended stays `SHELTER_NOT_VISIBLE`.
- Saved list: a `paused` arm (name, link to the page, not counted, id kept); availability cache key bumped to v2.
- Per-page `robots: noindex, follow` for the paused arm on both pages, whatever the site-wide flag says.

## Donation link safety (owner, 2026-11-06)

- The link is public only for a verified or paused shelter (`publicDonationOf`, the one door); the reveal response no longer carries it (the stored snapshot keeps its `donation`, no migration). Suspension takes the live link away in the same compare-and-set write as the suspend: it moves to pending (`proposedBy: null`) unless a newer proposal waits, which stays and the old link is only recorded; a reinstatement never revives a link. `registry.donation.remove` clears live and pending with a reason code and a note the shelter reads.
- A new proposal refuses userinfo and punycode/IDN hosts (`donationUrlProblemOf`); stored links are not re-checked.
- 2026-11-24 (owner): the shared host check (`linkHostProblemOf`, shared with linkify's `isLiveLinkUrl`) also names `ip_host` (IPv4 in any spelling, bracketed IPv6) and `port` (any explicit port, `:443` and an empty one included). Donation links refuse both on every write path (proposal, approval, `onboard:shelter`), with one approved message; stored links are not re-checked or changed (`donation-links:audit-hosts` counts them, read-only). Linkify already refused IP hosts; it refuses ports too since a follow-up PR the same day (owner-approved, 2026-11-24), so such an address in shelter text shows as plain text.
- 2026-11-12: it also refuses a LiqPay checkout session (`checkout_session`: a `liqpay.ua` path segment `checkout_<digits>_<token>`, a one-time page that expires). Approval checks the pending link against the same rules (`DONATION_LINK_REFUSED`), and so does `onboard:shelter`, whose link goes live with no approval; stored live links are still not re-checked.
