# Standing constraints

Applies to every phase, every pull request, every agent. Imported by `CLAUDE.md`.

These exist because each one was violated, and each violation cost real time. The reasoning
is recorded so it survives after the incident is forgotten.

---

## Time is not a decision input

There is no deadline on this project unless the owner states one explicitly in a phase's
brief. Absent that statement, assume none, and never infer one from context, tone, or a
previous phase's framing.

**When two options differ in quality and cost, choose quality.** The gate exists to
surface what something costs so the owner can decide, not to justify a shortcut.

**"Faster" is never a reason in a decision record.** If a cheaper option is chosen, the
record must state what quality was traded and what would trigger revisiting it. A
deviation documented for speed becomes permanent - the documenting is what makes it feel
resolved.

**Do not offer speed as a dimension when presenting options to the owner.** Describe what
each option achieves and what it costs in work. Do not label one "recommended (fast)" or
contrast "ships tonight" against "real rearchitecture." If time matters, the owner will
say so; presenting it as a variable invites trading away quality that was never offered
for trade.

The 150%-of-estimate gate condition (`.claude/commands/phase.md`, Phase 1) stays, but its
purpose is to inform the owner that something is larger than planned - not to prompt
cutting scope. Report and wait.

*Why:* a phase framed around an unstated deadline led to two options being presented as
"document the deviation (fast)" vs. "real rearchitecture" - a false economy that would
have shipped a home page contradicting its own design spec, on a deadline nobody had
actually set.

**Process latency is a stated owner cost (2026-10-04).** The owner has asked that review
and decisions run in parallel with building rather than ahead of it, per `CLAUDE.md`'s
working loop. This governs *when* a check happens, never *whether* it happens, and it
changes nothing about how product options are weighed.
*Narrowed 2026-10-17 (CLAUDE.md, working-mode amendment, inbox WM-B1):* outside Tier 1, a fix
for a non-blocking review note is committed without a second review. That is the one place a
check no longer happens. Tier 1 keeps every check, and product options are still weighed on
quality. (Superseded by the 2026-10-21 paragraph below: non-blocking notes are now reviewed in
their batch, and Tier 1's non-blocking notes move to a batch too.)
*Narrowed again 2026-10-21 (CLAUDE.md, "Who does what"):* only blockers loop. A PASS WITH NOTES
merges, Tier 1 included (after his smoke where SQL or auth is involved), and its notes are fixed
and reviewed together later, in one follow-up batch per area. A Tier 1 note that touches a live
security path is a blocker, so it is fixed and re-reviewed before the merge. Oleksii, verbatim:
"Only blockers loop. A STOP gets fixed and re-reviewed. PASS WITH NOTES merges (after my smoke if
SQL or auth is involved). Its notes go into one follow-up batch per area, fixed and reviewed
together later. Tier 1 notes that touch a live security path count as blockers; tests-only and
docs notes don’t." Every check still happens; a non-blocking note's check moves to its batch.

**Superseded in full, 2026-10-26** by `CLAUDE.md`'s "Working mode: lean": the tiered,
batched-notes process above is historical. A separate review round now applies only to lean
rule 1's categories (migrations/SQL, auth/access, R2 writes or deletes, GDPR/privacy, security
fixes); everything else merges on CI green plus the builder's own self-check. This still
governs only *when* a check happens, not *whether* - product options are still weighed on
quality, never on speed.

## How work is verified

**A user-interface item may not be marked done on the basis of inspecting markup.** It
requires a rendered assertion - a component test or a harness run - or a documented manual
device test with a screenshot. Text appearing in HTML is not evidence that anything works.
*Until the brand lands (CLAUDE.md, "Test logic, not looks"): the rendered assertion is about behaviour (a
component test, or a harness flow found by role, label or text), not geometry or a screenshot.*

*Why:* `/discovery` was reported as rendering because its HTML contained the expected card
text. An action row was sitting on top of the card and the swipe gesture was completely
dead.

**A claim of "passes" requires having run it.** Not believing it would pass.

*Why:* M0 reported `pnpm check` green when `node_modules` did not exist on disk.

**A test count is reported as the workspace total, or with each figure's scope named.** A
bare number ("272 unit tests") reads as the whole suite by default; a per-package count
handed over unlabelled invites exactly that misread, and the misread reads as a test loss.

*Why:* the fourth such incident in this project. E5's PR summary cited "272 apps/web unit
tests" with no total figure, against a real workspace total of 662 (607 at #39, before E5's
own 46 new tests) - the PR body itself had it right, scoped to `apps/web`; the chat summary
that repeated the same number without repeating the scope is what set off the alarm.

**A documented limit with no test exercising it is not a limit.** A constant, a floor, a
threshold or a viewport that appears in the source but in no assertion is documentation, and
it decays silently at exactly the rate the thing it describes changes.
*Until the brand lands (CLAUDE.md, "Test logic, not looks"), this holds for behavioural and data limits. Visual
limits (pixel floors, margins, viewports measured for layout) get no new tests; the one size
floor kept is the 48px target, tested once on the shared primitives.*
*2026-10-20: the existing visual-limit tests are removed, not frozen (Oleksii, verbatim:
"UI-measuring tests: yes, keep both V-B2 tests (the 48px shared controls and the focus indicator being present). They’re accessibility guarantees, not looks. Drop the rest that measure appearance."; CLAUDE.md, "Test logic, not looks").*

*Why:* the third variant of one failure. First conditional assertions (a test skipping its
own checks when the element was absent - which is the broken state). Then self-comparing
tests (asserting a value equals the constant that produced it). Now `MIN_SHELTER_MARGIN_PX`
carried a `SHORT_PHONE` entry from V2 that no loop ever ran, so that viewport's margin
eroded to exactly its own floor - 8.0px against a floor of 8 - with nothing red anywhere.
The same sweep found the harness's narrowest frame was 390 (an iPhone width) while the
product's stated audience is budget Android at 360, which was therefore unmeasured rather
than known-good, and measured a real clip once looked at.

**The mutation for a floor is crossing it, not perturbing the measurement.** A floor exists
precisely because it carries slack under the value it guards; a floor that fails on a 1px
change is a change-detector wearing a floor's name, and it will be re-based on every
legitimate layout change until it means nothing. To prove a floor works, move the real
measurement *past* it and check the failure names the value, the limit and the case.
*Until the brand lands (CLAUDE.md, "Test logic, not looks"), new floors are behavioural or data floors; existing
pixel floors are frozen, not extended.* *2026-10-20: those pixel floors are now removed, not
frozen (CLAUDE.md, "Test logic, not looks", his decision of that date).*

*Why:* the instruction given for `MIN_SHELTER_MARGIN_PX` was "shrinking the margin by 1px
must turn it red." It could not, by construction — the floor was 8 against a measured 12 —
and the only way to satisfy it would have been to re-base the floor onto the measurement,
which the comment above that constant already forbids. Costing the card 5px instead crossed
the floor and produced the right failure. The instruction was withdrawn once its own
evidence was in.

**Ask of every test: would this fail if the thing it guards were broken?** If you cannot
answer, the test is decoration.

*Why:* a harness lock measured wall-clock event delivery rather than gesture velocity, so
it passed under load and failed when idle - silently, on a shared runner.

**"Theoretically possible but practically unlikely" is not a review verdict.** Verify, or
record as unverified. Never as unlikely.

*Why:* three findings dismissed that way - listener churn on every render, a commit path
depending solely on `transitionend`, and a conflict between two stated photo dimensions -
were all real.

**An accessibility technicality never closes a design requirement.** `docs/design/README.md`
is the authority on what the product must do; WCAG is the floor beneath it, not the ceiling
above it. "The markup doesn't carry a role that would make this mandatory" answers a
different question than "does the design specify this," and only the second one closes a
follow-up.

*Why:* E1.5's residue check closed a 2D arrow-key-navigation follow-up as won't-do because
the gallery grid carries no ARIA `grid` role - a correct answer to a WCAG question nobody
had actually asked. `docs/design/README.md`'s own "Keyboard" table specifies exactly that
behaviour, independent of ARIA role, and had been sitting unread the whole time.

**When a mock exists, open the mock.** A prose summary of a design is not the design. If a
surface has a mock file, build from that file - a README's description of it is a lossy
secondary source.
*Until the brand lands (CLAUDE.md, "Test logic, not looks"), the mock decides structure and content (which fields,
states and copy), not pixels or styling.*

*Why:* E3's pagination was built from the design doc's prose summary rather than the mock.
It shipped bare chevrons with a conflicting aria-label (WCAG 2.5.3 failure), no «з N»
count, and spacing off the design's scale.

**When no mock exists, the prose is the spec.** Companion to the rule above. If a surface
has no mock frame, the design document's prose is its specification and must be read
before building. Not finding a frame does not mean the surface is unspecified.

*Why:* the home page was built as a standalone route while `docs/design/README.md:427`
specified a band above the gallery grid. The frame search returned nothing and the prose
was never read.

**A test may not compare output against the same constant the code renders.** Assert
against the design's own literal copy, transcribed from the mock. A test that checks a
variable equals itself passes against any value.

*Why:* two E3 harness tests did exactly this and survived to round two.

**An interactive element ships with its focus-visible styling and a test.** Focus is not
polish applied later; a keyboard user has no other way to know where they are.
*Until the brand lands (CLAUDE.md, "Test logic, not looks", V-B2): focus visibility comes from the shared
primitives, and is tested once for presence (a focused control shows an indicator when
tabbing), never for its appearance.*

*Why:* V2 shipped five components - filter chips, reset, sort links, pagination controls,
no-match buttons - with no focus indication at all. The reviewer caught it; nothing in the
gate would have.

**Local Postgres and Neon are not the same database.** A green local suite proves nothing
about production behaviour for anything that touches the driver, the connection, or SQL the
two dialects handle differently. Any such change needs a check against a real Neon instance
before it is called verified - a local integration test against `docker-compose`'s
`postgis/postgis` image exercises the `postgres-js` driver only, and this repo runs a second,
genuinely different driver (`drizzle-orm/neon-http`, `@neondatabase/serverless`) against
production. The two return different raw result shapes from the same query family; a fix that
only ever ran against the local branch can look correct while being wrong on the branch that
actually ships.

*Why:* `feedRepo.hasActiveSeenSet` (Phase R, R1) used a raw `db.execute(sql\`...EXISTS...\`)`
call. Every local test passed - the local branch always runs against `postgres-js`, whose
`.execute()` returns a `RowList` array. In production, `packages/db/src/client.ts` selects
`drizzle-orm/neon-http` for any `.neon.tech` host, whose `.execute()` returns `{ rows: T[] }`
instead - a plain object, not an array - so the same code silently returned `false` regardless
of the real answer. Caught on review, not by any test run against the branch. The fix
(`.select().limit(1)` instead of raw `.execute()`) is adapter-agnostic by construction - this
constraint exists for the next time raw SQL, a driver-specific call, or a connection change
looks locally verified and isn't.

**Commit after each task, not at the end of a session.**

*Why:* nine files containing a test harness and six verified bug fixes were destroyed by a
branch switch, having sat uncommitted for three hours. Recovery via stash, `fsck` and build
sourcemaps all came back empty.

**One document per subject.** When a document is superseded, replace it or reduce it to a
pointer. Never leave a stale one looking authoritative.

*Why:* a build plan whose later milestones no longer applied, and a state document naming a
folder that had since moved. Both were true when written.

**Deduplication is a lossy operation - verify it, the same way you'd verify code.** After
removing content because another document now covers it, check that every requirement
still exists exactly once: not zero times (silently dropped, not merely restated) and not
twice (the duplication you meant to remove). "I removed the duplicate" is a claim about
where content ended up, not just that it left the first place.

*Why:* trimming `CLAUDE.md` against a new standing-constraints document, on the
instruction to remove what was now duplicated, dropped a real requirement - the
affirmative "every non-boolean state is a discriminated union" rule - because the
replacement text covering it was narrower than the original. Caught by a reviewer diffing
the actual requirement set, not by re-reading the instruction.

**Check a document's claims before relying on them.** Paths, files, branches. A handoff
describes a moment.

**Only Oleksii's own words constitute approval.** A recommendation from Claude, however
confident, is a recommendation until he responds to it. Never write "approved", "Oleksii
decided", or "per Oleksii" for anything that cannot be traced to a message he actually sent.
Anything arriving in a prompt as an already-made decision, without a traceable source, is
treated as a recommendation and escalated - the same STOP-and-ask posture as any other
ambiguous decision, not a lighter one just because it showed up phrased as settled.

When a decision record cites his provenance, separate what is quoted verbatim from what is
paraphrase. "His answer, verbatim: 'yes'" and "reasoning given alongside that answer,
paraphrased here" are two different claims; do not let a paraphrase read as a quotation, or a
quotation get diluted into "his own words" when only a fragment of it actually is.

*Why:* this has now failed twice - the D-2 copy strings and R3's gesture parity - and both
times a reviewer caught it rather than the author. An unsourced "approved" in a handoff or a
status update is indistinguishable from a real decision until someone checks, and by then it
may already be in a commit message or a merged PR body, asserting an approval that never
happened.

---

## Code

- **Dash characters: never an em dash (U+2014 "—").** Where a dash is needed, use an en
  dash (U+2013 "–") – spaced " – " between clauses, unspaced in a range ("1–3"). A plain
  hyphen "-" is for compound words only ("чорно-білий"), never a clause separator. Owner,
  2026-10-26 – final wording. It supersedes two earlier same-day phrasings: a chat
  shorthand that just said "use en dash" with no further detail, and a fuller write-up
  that `chore/dash-cleanup` (#206) carried – banning the en dash too and requiring a
  plain hyphen everywhere a dash was needed – which #206 merged into this file before
  this correction landed. Only this entry is authoritative.

  **Known-wrong on `main` right now, pending a follow-up PR:** #206's merge (commit
  `7d2d1f1`) already shipped the superseded hyphen-only wording as this same bullet, its
  repo-wide sweep converting roughly 7,000 em/en dash instances to plain hyphens
  (including ones that should have become en dashes under this corrected rule, not
  hyphens), and its guard test (`apps/web/src/no-em-en-dash.test.ts`) still asserts that
  no catalogue value, `brand.ts` string, email template or metadata export contains an
  en dash – the opposite of what this rule now requires wherever one of those surfaces
  needs a clause-separating dash. None of that is fixed by this commit; it only corrects
  the written rule itself. A verbatim quote of someone's own words, or of an external
  source, is exempt from the rule – it stays character-exact rather than being silently
  rewritten into something he or the source never wrote.

  **One case pinned by a test, not just by the written rule (PR B, the SEO review of
  page titles):** `apps/web/src/brand.ts`'s `TITLE_TEMPLATE` separator is an en dash
  (U+2013) – not an exception to the rule above, an instance of it, now that en dash is
  the general clause separator rather than banned. (It predates this correction: the
  owner specified it, verbatim, while the hyphen-only wording was still current –
  "The title separator is « – » (U+2013)... No «-» or «—»" – which is why PR B's own
  commit still calls it a "named exception"; that framing is superseded along with the
  rest of #206's wording.) What's still worth a note of its own: it's the one place the
  en-dash half of this rule is pinned by a test asserting the character itself
  (`apps/web/src/no-em-en-dash.test.ts` asserts it's exactly U+2013, not merely that it
  isn't a hyphen or an em dash; `apps/web/test/harness/page-titles.harness.ts` pins the
  same separator against a real rendered `<title>`) rather than resting on the written
  rule alone, the way a comment or a doc string does. The em-dash-ban half is pinned far
  more broadly – the same test file's other assertions, throughout the catalogues,
  `brand.ts` and every metadata export.
- **No `any`.** Biome errors on it.
- **Every state that isn't a boolean is a discriminated union**, generics over string
  enums, distinguishing field named consistently within a type (`kind`, `status`, or
  `source` - pick one per type). If a boolean flag needs a comment explaining what it
  means in each state, that comment is the union struggling to get out.
- **`now` is a parameter** to any function that should be pure. Never read the clock inside
  one.
- **Two facts that happen to be true at the same time are not one fact.** Before collapsing
  two conditions into a single flag "so they can never disagree," find the state where they
  diverge. If a plan or a design document reserves that state on purpose, the conditions stay
  separate constants and the relationship between them - usually an asserted implication, not
  a shared boolean - is what actually protects the invariant the single flag was trying to.

  *Why:* `NOINDEX_EVERYTHING` (#43) already conflated "the registry holds no real shelters"
  and "the site is publicly discoverable" into one flag, unreviewed, across a phase
  boundary. Phase D's D-1 inherited and named the conflation rather than introducing it -
  found only when `docs/build-plan.md`'s launch-gate paragraph, sitting two lines below the
  edit, turned out to reserve exactly the state where the two facts diverge: a verified real
  shelter can exist, reachable by direct link, before the site is meant to be publicly
  discoverable. One flag could not express that without either deleting the window or naming
  itself after only one of the two facts.
- **Public views are built with `pick`, never `omit`.** `omit` is allow-by-default: a field
  added to a domain object appears in the API silently. The fields being withheld are
  shelters' exact addresses and phone numbers.
- **Every handler goes through `implement(contract)`**, which is what applies output
  stripping. The type system cannot enforce this; a test does.
- **Comments explain *why*.** Update any comment your change invalidates - a wrong
  rationale is worse than none, because the next reader trusts it.
- **No brand strings** in `packages/domain` or `packages/contracts`.
- **Justify every dependency** beyond what is already in the catalog.
- **Keyset pagination, never `OFFSET` - with one named exception.** `gallery.list` and
  `gallery.relaxationCounts` may use `OFFSET`, because the gallery's numbered pages
  (`?stor=N`, indexed, degrading to a plain list without JS) are a product requirement a
  keyset cursor cannot serve at all - not a discipline question, a shape one. Bounded at
  2,000 matching rows per filter combination (~83 pages at 24/page) - not because
  Postgres struggles with the row-skip (it wouldn't, even at 20,000), but because past
  that depth numbered pagination has stopped being a sensible way to browse anything, and
  the fix is better filtering, not a higher cap. Beyond it, `gallery.list` caps navigable
  pages at the boundary rather than serving unbounded depth.
  `feed.list` (the deck) stays keyset - this exception does not extend to it, and any
  other `OFFSET` in the codebase is the finding it always was. Full reasoning in
  `docs/gallery-contract-decisions.md` §1.

  ⚠ 2,000 is confirmed, not a placeholder - but it is a number to revisit if the corpus
  legitimately approaches it, not a permanent ceiling, in the same sense CLAUDE.md's
  decision #6 treats its verification-evidence thresholds as reviewable rather than fixed
  forever.

---

## Product rules that are not negotiable

**Freshness is honest and never alarming.** Freshness is shown in words only; no pips (owner,
2026-11-18: a shelter admin read them as a rating or an online status). Never red, never amber,
never opacity as a carrier of meaning. An unknown field reads
as «Не записано» - never as "no", never as an error.

**A fostered animal never gets a map pin.** City-precision location renders as a place
name. A pin would claim precision that does not exist, and no exact address of a foster
carer is ever stored or shown.

**The swipe is filtering, not judging.** *(Retired 2026-11-02: the swipe deck is removed, owner decision. Kept as history; the copy that still mentions it awaits the owner's copy table.)* «Не зараз», never "nope". A right swipe is an
inquiry, not a match - the shelter is not swiping back. No stamps, scores, streaks or
celebration.

**The platform never touches money.** Donations are external links to the shelter's own
payment page, with the destination domain visible before the user taps.

**No real shelter data in the repository.** It is public. Seed data is fictional.

---

## Removing a false claim is not the same gate as adding one

**Deleting a claim never requires the approval that adding one does.** A deletion can only
reduce what a page asserts - it cannot introduce a new claim, a wrong translation, or an
unapproved tone, which is what the Ukrainian-copy gate exists to catch. When a shipped change
makes existing copy false, delete the false part immediately; do not hold the shipping change
hostage to writing its honest replacement, and do not leave the false copy live while the
replacement is drafted.

**"Delete first, write later" is two separate actions, not one skipped.** The deletion needs no
new Ukrainian and can land the moment the falsehood is found. The honest fuller replacement
still goes through the same authoring process any new user-facing copy does - a narrower true
sentence today does not excuse a sloppier one when the fuller version is finally written.

**A narrowed commitment is recorded as narrowed, not as satisfied.** If a page used to promise
more than the deletion leaves it promising, say so in whatever register tracks that commitment
(this repo's commitments table, `docs/observations.md`'s commitments-register note, or
equivalent) - "temporarily narrowed, restoring a fuller version in `<row>`" is a different, true
statement from silently letting the shorter sentence look like the whole of what was ever
promised.

*Why:* R1 (Phase R, 2026-09-09; the deck and its `swipes` table were retired 2026-11-02/03) wired real per-device swipe memory into the deck, which made
two live sentences false the same day it shipped - `/prytulkam` §3's "both browsing methods show
everyone" and `/pro`'s "no cookies," each requiring a fuller honest replacement that wasn't
written yet. Treating the deletion and the replacement as one blocked action would have held a
real bug fix off `main` for copy that didn't exist yet, for no safety gained: a shorter true
sentence needs no more review than a false one needs less.

---

## Commitments the «Для притулків» page makes

`/prytulkam` (Phase T) is the page a shelter is *sent* to in an outreach message.
Everything on it is deliberately a description of how the system behaves rather
than a promise about the future, so that each claim **breaks loudly** - someone
reading the relevant code sees the page contradicting it - instead of quietly
becoming false.

That only works if the list is written down. These are the claims, the key each
lives in (`packages/i18n/src/messages/uk.ts`, `forShelters.*`), and the change
that would falsify each one. Any work in those areas has to walk into this list
rather than around it.

⚠ Active - the Ukrainian landed in Phase T; `forShelters.*` holds no `COPY_PENDING`
placeholders (`copy-status.test.ts` asserts this and stays red if one reappears).
The commitments below are enforced as written, not merely settled in substance
awaiting copy. Row 8 is retired with the swipe deck (2026-11-02); see its own entry.

| # | Commitment | Key | Falsified by |
|---|---|---|---|
| 1 | **Ordering inputs are date, plus card completeness in the deck - and nothing else.** *(The deck is retired as of 2026-11-02; the list is date-only.)* «Це все, що впливає на порядок.» | `whatHappensToAnimals` | Any new ranking input. Paid placement obviously, but equally a "featured shelter" flag, a manual boost column, or a relevance score on the list surface. The list is date-only today (`GallerySortSchema` is closed at `freshest`/`longest_waiting`, and `gallery-repo.ts` deliberately does not call `scoreAnimal`); the deck re-ranks within a page on freshness 0.5 / completeness 0.3 / preference 0.2 (`DEFAULT_SCORING_POLICY`). **Phase 2 is rewarded-video ads (`docs/stack-decision.md`, "Phase 2 — rewarded-video ads"). Ads sitting *beside* listings leave this true; ads influencing *order* make it false.** **§3's ordering paragraph is his PR 6 text** (`D:\opika-worktrees\pr6-copy-uk.md` §1.6): «спочатку ті, чиї картки оновлено найновіше, або ті, хто чекає найдовше» - «оновлено» meaning the cards' confirmation date (`last_confirmed_at`, K-Q14 (a)); the inputs and the closing «Це все, що впливає на порядок.» are unchanged, pinned in `copy-status.test.ts`. K2's ordering note (F-T1) is PR 5's. **Since 2026-11-24 (owner-approved, after #575)** §3's ordering sentence reads «…або ті, хто чекає найдовше (серед карток, оновлених за останні 30 днів). Людина обирає сама. Просування немає.», and K2's `orderNote` adds the same bracket, because «Зачекались» lists only cards that are not stale (row 8's named exception); both pinned in `copy-status.test.ts`. **Also falsified by:** a stale bound other than 30 days (`DEFAULT_FRESHNESS_POLICY.agingMaxDays`, pinned beside the copy in `NoMatch.test.tsx`), or «Зачекались» leaving out anything but stale cards. |
| 2 | **A shelter is never told that someone looked at a card.** «Ви не дізнаєтеся, що хтось дивився картку, поки ця людина сама вам не напише.» | `noObligation` | Any shelter-facing surface that reports adopter engagement. This is closer than it looks: the data already exists and is already indexed for exactly that query - `reveals` stores `(adopter_id, animal_id, shelter_id, revealed_at)` **with `reveals_shelter_id_idx` on `shelter_id`**, and `swipes` stored `(adopter_id, animal_id, direction, swiped_at)` *(retired 2026-11-03: the `swipes` table and `swipes.record` are gone, migration 0022)*. It is true today only because no shelter-facing surface exists at all. **H2 (internal admin) is where this breaks by accident** - a "12 people took your contact this week" tile is one query, not a migration. **Watch item (wiring review, finding 6, 2026-10-15; resolved in code 2026-10-17, kept as a watch item):** deleting a draft used to answer `WAS_PUBLISHED` with `reason: "has_activity"` when a swipe or reveal referenced it, which would have told a shelter that someone swiped or revealed that animal. Resolved by K-Q9 (Oleksii, verbatim: "K-Q9: yes, one refusal for both cases.") plus DR-F1 (`swipes.record` *(retired 2026-11-03)* refused a non-discoverable animal, as reveals already did, so activity implies the animal was public): `animalsDeleteDraft` now answers one `WAS_PUBLISHED` with no `data` for both causes, pinned by `handlers.test.ts` ("refuses a once-public draft and a referenced draft with the same answer"). **Still watched:** no refusal, error, message or history line may ever distinguish "has activity" from "was published", or otherwise vary with whether adopters acted on an animal. The same holds for the shelter's history of its own animal writes (K-Q7): it records the shelter's actions only, never adopter data. **From PR 6 every shelter has K2's animal list and its own history:** both are inventory and the shelter's own actions only (the list's rows, `apps/web/src/kabinet/handlers/animals.ts`; history, `packages/domain/src/shelters/history-no-engagement.test.ts`), and the K2 list's answers don't vary with adopter activity (PR 5's review). The watch items above stand. |
| 3 | **Free today and later, with advance notice if that ever changes.** «Якщо це колись зміниться, ви дізнаєтеся заздалегідь, а не з рахунку.» | `cost` | Introducing any shelter-side charge without notifying every onboarded shelter first. Note the commitment is not "free forever" - it is *notice before change*, which is a promise about conduct and survives a pricing decision made honestly. |
| 4 | **Opika never contacts an adopter on a shelter's behalf, and never speaks for them.** «Opika не пише за вас, не пише від вашого імені і не спілкується з нею замість вас.» | `whoContactsWhom` | Any messaging, auto-reply, or notification feature that puts the registry between the adopter and the shelter. Including a well-meant "we let the shelter know you're interested." |
| 5 | **The registry never touches money.** «Сайт не бере і не переказує грошей…» | `money` | Payment handling of any kind, including donation collection routed through the platform. Already a standing product rule above; listed here because the shelter-facing page states it as a commitment *to them*, which is a second, independent reason it cannot quietly change. **Donation link (owner, 2026-11-06, copy table B8, B9):** the link shows on the shelter and animal pages only for a verified or paused shelter (`publicDonationOf`); an early listing, a review, a rejection or a suspension shows none, and the reveal response carries none. `forShelters.money` («коли притулок пройшов перевірку») and the `/prytulkam` money line («Кнопка є лише в перевірених притулків.») say so, as does §7 since 2026-11-19 («Посилання на донати можна додати після перевірки притулку, якщо воно у вас є.»). **Also falsified by:** a public view that reads `shelter.donation` without `publicDonationOf`, or a link shown while the shelter is neither verified nor paused. |
| 7 | **The freshness date says only what it measures.** The page claims no more than the data model records. Until 2026-10-07 that was edit time, so the copy said «коли інформацію востаннє оновлювали» and not «коли ви востаннє підтверджували». **Since H2-3 the data model records a confirmation** (`listing.confirmedAt`, column `last_confirmed_at`), and the wording catches up via `docs/h2-copy-sheet.md` B1 (Oleksii's Ukrainian). **Moved 2026-10-21 (designer round 1, S6; Oleksii's DR1-Q1, verbatim: "the shelter’s freshness sentence leaves the deck and animal pages and shows only on the shelter page. «Оновлено … тому» stays on every card."):** B1's ¶1 was his DR1-Q1 text, «…а на сторінці притулку – ваше речення про те, як часто ви це робите, вашими словами.». **Moved again 2026-11 (the shelter description absorbed the sentence, owner decision):** the shelter's words are now one «Про притулок» text, written in the kabinet by the shelter (or by the operator), and B1 reads «…а в розділі «Про притулок» на сторінці притулку ви самі розповідаєте, як часто це робите.» in ¶1 and «Текст про притулок пишете ви, коли вам зручно, і можете змінити його будь-коли: …» in ¶2, pinned in `copy-status.test.ts`; ¶3 is unchanged. The text renders on `/prytulky/{id}` only (`features/shelters/ShelterAboutSection.tsx`), never on the animal page, its overlay, the deck card or the gallery card (`about-only-there.test.tsx`), and no card view carries it (`ShelterSummaryViewSchema`). It is shown verbatim: nothing is substituted and braces are plain text. **Also falsified by:** the «Про притулок» text rendering on any card or animal page again, or leaving the shelter page. | `whyHowOften`, `freshness.updatedAgo` | **Changed 2026-10-07 (H2-3/H2-14, migration 0006):** `freshnessOf` is now fed the listing's confirmation (`listingFreshness` in `apps/web/src/api/handlers/`). That is set at publish, and by «Ще шукає» / «Ще домовляються» once the kabinet ships (K2, one animal per tap, no bulk). Form edits never move it. A photo add, reorder or removal on a card people can see does (RH-B7, Oleksii, 2026-10-17); on a draft, adopted or withdrawn card it doesn't, since those carry no date. It was backfilled from `last_updated_at`, so today's cards read exactly as before. **Changed 2026-10-17 (K milestone PR 4; his answer, verbatim: "D4 / RH-B7: approved, option (i), with your §7.3 wording for commitment #7 as written. B1/B2 copy still due by PR 6."):** every photo write to a published or reserved card sets the date (`listingAfterPhotoChange` in `packages/domain`, written by `writePhotosIf` under a compare-and-set on the listing), and a pending «Ще шукає» undo expires with it (K2's «Скасувати» then answers `UNDO_EXPIRED`; its copy, PR 5, must allow for that). **B1 is live since PR 6 of the K milestone**, which opens editing and confirming to every shelter (row 6). His text (`D:\opika-worktrees\pr6-copy-uk.md` §1.3), pinned in `copy-status.test.ts`: «Людина, яка обирає між двома собаками, ніяк не дізнається, про кого з них писали минулого тижня, а про кого — позаторік. Тому на картці видно, коли ви востаннє підтвердили, що тварина ще шукає дім, а на сторінці тварини — ваше речення про те, як часто ви це робите, вашими словами.» «Дату ніхто не вписує вручну: вона оновлюється, коли ви публікуєте картку, натискаєте «Ще шукає» чи «Ще домовляються» або змінюєте фото. Правки в тексті дату не змінюють - так вона показує саме те, що обіцяє. Речення пишете ви, коли вам зручно, і можете змінити його будь-коли: «оновлюємо щосуботи», «дзвоніть, ми скажемо точно», «влітку рідше».» It names everything that moves the date (publish, «Ще шукає» / «Ще домовляються», a photo change on a visible card) and says a text edit doesn't, so the number can be read literally; «оновлювали» and «один раз» are gone. **B2 stays «Оновлено {days}»** (K-Q14, Oleksii, verbatim: "K-Q14 (Q1): option (a), keep «Оновлено {days}». Reason: the date only moves on publish, «Ще шукає» / «Ще домовляються» or a photo change, so a card can look older than it is but never fresher than it is. /prytulkam §8 says exactly what moves it."), and §3's ordering sentence reads «чиї картки оновлено найновіше» in the same sense (row 1). H2-15's rename of `Freshness.updatedAt` to the confirmation's name happens in PR 6, code only (his K-Q14 note: "code only; no copy change"). **Falsified by:** any write path that moves `confirmedAt` without a shelter's explicit confirmation (a form edit bumping it, a bulk "confirm all", a background job "refreshing" dates); a photo change on a visible card is one of the shelter's own confirmations, by his decision (RH-B7). Also falsified by a photo write by anyone but the shelter (none exists: the onboarding script creates animals with their photos at publish, P-T9); a bulk photo operation across animals; shipping the kabinet's edit or confirm actions before B1's replacement copy lands; B1's copy omitting photo changes from what moves the date; or widening the copy to claim a confirmation for anything the shelter did not explicitly confirm. §8's whole argument is that the number can be read literally. |
| 6 | **A person stands behind the site, and the page says exactly what that person does.** «Доступ до кабінету я надсилаю сам — листом на адресу, яку ви мені вкажете.» (§7, A1) · «Тварин і профіль притулку ви ведете самі в кабінеті: картки можна додати одразу, а опублікувати – після схвалення, коли в профілі є контакт.» (§7, owner-approved 2026-11-19; the offer to enter a new shelter's first cards is gone from it) · «Кожна опублікована картка в кабінеті має кнопку «Уже вдома». Після неї картка одразу зникає з галереї, а у вашому списку лишається з позначкою «Удома». Фото, імʼя, назва притулку, місто й місяць зʼявляться на сторінці «Уже вдома». Даних родини там немає. Якщо не хочете показувати тварину, зніміть галочку у вікні «Уже вдома» або приховайте її пізніше у списку.» (§9; its last three sentences owner-approved 2026-11-30) · «коли ви пишете на цю адресу, відповідаю я» (§10, A3) | `whatToPrepare`, `whenAnimalFindsHome`, `whoIsBehindThis` | **Rewritten by PR 6 of the K milestone** (K-Q3, Oleksii, verbatim: "K-Q3: live immediately. PR 6 rewrites commitment #6."), which opens shelter writes for every shelter: `SHELTER_WRITE_POLICY` (`apps/web/src/kabinet/access.ts`) is the production `open` variant, and every shelter's own admins write through `decideAccess`, the one choke point. The K-Q17 allowlist that came before it (`KABINET_WRITE_ALLOWLIST`, his own test shelter only, PR 2-5; his words, verbatim: "PR 6 deletes all of it. Approved as a temporary mode with that fixed end.") is deleted, and `allowlist-removed.test.ts` scans every file under `apps/` and `packages/` for the variable's name, so a value left in Vercel until his post-deploy step can never be read (0.3e, verbatim: "0.3e: the source scan. Deleting the Vercel variable is my post-deploy step 8.1."). From PR 6 a shelter enters and keeps its own animals and profile, a card it publishes goes live with no review of the card (K-Q3; the shelter itself must be verified, or listed before verification by the operator and labelled (below), and not paused, which holds for the gallery: a paused shelter's animals are in no list, search, count or sitemap, while its own pages answer for a served animal with a fixed notice and a reason label, no contact reveal (`SHELTER_PAUSED`), and noindex; owner, 2026-11-04), and «Уже вдома» is the shelter's own (K2, on published and reserved cards). So §7 and §9 no longer say the operator enters or removes anything: «ви розкажете, а я внесу все сам» and «напишіть, і я приберу» are gone (his Q3 and Q4), replaced by his PR 6 text (`D:\opika-worktrees\pr6-copy-uk.md` §1.1, §1.2). **What stays a person's work, and stays true:** verifying each shelter (§6: since 2026-11-19 (owner decision, (a′)) a registered organisation on its ЄДР entry plus a video call or an operator's open-sources check, an unregistered initiative on a video call or an open-sources check plus one reference; no form needs the call unconditionally; `DEFAULT_VERIFICATION_POLICY`. **Amended 2026-11-24 (owner, verbatim: "Initiative ongoing-work rule: types approved. D1 yes, D2 yes (as listed), D3 yes (12 months). Copy rows 1–10 approved as written."):** (a′) is now (open sources OR a call) AND (one independent reference OR documented ongoing work), the latter an `ongoing_work_record`: the month and issuer of at least two documents (a vet receipt, a food purchase, transport, other) from at least two different months, none in the future and none older than 12 months, the documents themselves never stored. §6b says so in his row 9, after «Ваш другий номер телефону – не рекомендація.»: «Замість рекомендації підійдуть документи вашої постійної роботи – наприклад, чеки ветклініки щонайменше за два різні місяці. На сайті я їх не зберігаю.»; the privacy page's verification paragraph names the month and issuer (row 10). No form needs a reference unconditionally any more. Both form sentences lost their video call and §6b its two opening call sentences that day as false ("Removing a false claim"); PR #541 replaced the per-form sentences with his R5 text: §6 ¶2, for every form, «Я дивлюся відкриті джерела: сайт і сторінки притулку, реєстр організацій, відгуки. Якщо їх не вистачає, я напишу вам і попрошу щось додати – наприклад, рекомендацію або коротку розмову.», and §6b, for unregistered initiatives only (owner, 2026-11-19), «Незареєстровані ініціативи я теж перевіряю дистанційно. Я дивлюся відкриті джерела і прошу одну рекомендацію від когось іншого, ніж ви – сусідній притулок, ветклініка, з якою ви працюєте, будь-хто, хто може підтвердити, що ви існуєте і робите те, що кажете. Ваш другий номер телефону – не рекомендація. Якщо відкритих джерел замало, домовимося про коротку розмову.»; the approval email and kabinet note (`kabinet.email.applicationApproved.pending`, `kabinet.profile.pendingNote`, `pendingNoteLead`) promise only that he writes if open sources fall short. **Amended 2026-12-23 (owner, «Ок на варіант A», then the same day for initiatives):** since 2026-12-23 a registered organisation is verified either on open sources the operator has reviewed (one click in the queue) or on its ЄДР entry together with a call; the form is recorded, and the name, ЄДРПОУ, date and address are optional and written in S4. An unregistered initiative, too, is verified on an operator's open-sources check in one click; a reference (or documented ongoing work, still accepted) and a call only when that falls short. `DEFAULT_VERIFICATION_POLICY`: registered = (open sources OR ЄДР registration) AND (a call OR open sources), initiative = (a call OR open sources) AND (open sources OR a reference OR an ongoing-work record), so one `open_sources_review` satisfies every form; no form needs premises (migration 0036). §6b is his text, verbatim: «Незареєстровані ініціативи я теж перевіряю вручну і дистанційно: дивлюся ваші сторінки, як давно й регулярно ви показуєте тварин і що про вас пишуть інші. Якщо цього замало, я напишу вам і попрошу рекомендацію – від сусіднього притулку чи ветклініки, з якою ви працюєте, – або коротку розмову.»; «Ваш другий номер телефону – не рекомендація.» and the ongoing-work sentence are gone from it (the privacy page's ongoing-work wording stays). `verification-claim.test.ts` reads the live §6 and §6b and fails if a sentence presents a call, a reference or ongoing-work documents as always required while the policy requires none of them of any form, and if §6b drops the open-sources basis or stops naming unregistered initiatives; copy that again promises a call, a document or a date the operator doesn't keep falsifies this row, and so does a write path that stores a work document itself, or a shelter-facing read that shows a record; pinned by `copy-status.test.ts` (R5) and `registration-email.test.ts`); creating it and sending cabinet access (only `registry.admins.invite` creates an invitation, A1); the verified data the operator records (the form; name, ЄДРПОУ, address when recorded), read-only to the shelter, and the shelter's own city once it is verified, paused or suspended (locked by status since 2026-12-23: `updateIdentity` answers `CITY_LOCKED` and the kabinet says «Місто підтверджено під час перевірки. Щоб змінити його, напишіть мені.» beside the operator's address; still also locked by recorded premises before that, D4; an animal's own foster city stays the shelter's to edit; `isCityLocked`); approving each donation link before it is live, never while the shelter has no recorded legal name (an initiative: contact person) to check the account holder against (owner, 2026-12-23: `registry.donation.approve` answers `LEGAL_NAME_MISSING`, and «Схвалити» waits with «Спершу запишіть юридичну назву в картці притулку.» or «Спершу запишіть контактну особу в картці притулку.») (and removing one, with a reason the shelter reads: `registry.donation.remove`); a link shows only for a verified or paused shelter and stops being live the moment the shelter is suspended, moving to pending, and a reinstatement never revives it by itself; entering a new shelter's first cards when asked (an `onboard:shelter` run, which only adds new animals, his Q3; the page no longer offers it since 2026-11-19); and answering mail at the contact address personally (A3, kept as is). History: the read-only kabinet's A2 (row 89, final 2026-10-14: «…Кабінет притулку вже є, але лише для перегляду…») was live from the wiring PR (#99) to PR 6, and the K-Q17 conditional («true for every shelter outside the allowlist») from PR 2 to PR 6. **The «Уже вдома» page (owner, 2026-11-30):** an adopted animal is shown there by default, and the shelter hides it in the «Уже вдома» dialog or later on the adopted card (`set_showcase`); one switch, so hiding also returns the animal's own 90-day «Уже вдома» page to not-found (`homeFoundPageOf`). **Also falsified by:** a hidden animal on either page; a card there carrying more than the photo, name, shelter name, town and month (`ShowcaseCardViewSchema`, pinned by `showcase.test.ts`), or the exact adoption date; or a hide that doesn't take effect at once. **Falsified by:** self-sign-up, or any invitation the operator didn't send (one exception, owner 2026-11-18: self-registration behind `SELF_REGISTRATION_ENABLED`, off in production until his rehearsal; with the flag on, §7's A1 sentence and §11 render `uk.registration.whatToPrepareAccess` and `howToStart`, his Phase 0 copy, and `no-self-serve-yet.test.ts` admits exactly one more membership writer, `self-registration-repo.ts`; a self-registered shelter is an `application` nothing of which is public until he approves it, and its first early-listing period starts with that approval, unless he verifies it in one click from the queue (owner, 2026-12-22; one click, «Перевірено – …», since 2026-12-23): that one write records the form alone and one open-sources check on the application's own link and verifies it with no early-listing period, `early_listing_since` never set and no `early_listing_allowed` line written, `registry.applications.acceptAndVerify`, pinned by `applications-verify.test.ts`); a donation link going live without the operator, or staying live through a suspension, or a reinstatement that brings one back; a verification that isn't a person; an auto-reply, a ticket form or a second person answering the address; copy that again says the shelter can't enter or change its own animals, or that the operator must do it for them (removing everything when a shelter leaves, §9b `howToLeave`, is the one place the page says the operator still acts on a shelter's cards, and it stays true; §7's offer to enter the first cards was removed 2026-11-19); a shelter write that skips `decideAccess` (one shelter writing another's data, or a support view writing at all); or any environment variable that opens or closes a shelter's writes again. **Listing before verification (owner, 2026-11-04; the amendment the copy table's B9 names), his commitment verbatim:** «Поки триває перевірка, я можу дозволити притулку показувати тварин – до 60 днів, один раз продовживши. Такий притулок позначено «на перевірці» на кожній сторінці. Позначку «перевірений» він отримує лише після повної перевірки. Якщо щось викликає сумнів, я прибираю показ одразу.» The mechanism sits beside the verification state machine (`packages/domain/src/shelters/verification/early-listing.ts`, `shelters.early_listing_since`): only the operator allows or revokes (`registry.earlyListing.*`), the minimum evidence is any one of open sources (since 2026-11-19), a site visit, a reference or an ongoing-work record (since 2026-11-24, D1), for any legal form, a period is `EARLY_LISTING_DAYS` (60) read against the clock with no job, at most two periods (the second needs a written note), `start_review` keeps the permission while approve, reject and resubmit clear it, and the shelter's pages are noindex and out of the sitemap while it runs. Early-listed cards rank exactly as verified ones do (no boost, no penalty; commitment 1) and the new history lines name actions only (commitment 2). **Also falsified by:** any public surface of an early-listed shelter without the label «на перевірці», an allow by anyone but the operator, an expiry that stops being enforced, a third period, or such a shelter appearing in the sitemap or indexable. Pinned by `early-listing.test.ts` (domain, db), `early-listing-pages.test.ts` and `registry.test.ts`. Pinned by `copy-status.test.ts` (A1, §7's last paragraph, §9), `no-self-serve-yet.test.ts` (memberships only through the operator's invitation and the automatic accept; the §7, §9 and §10 sentences live), `shelter-writes-open.test.ts` and `access.test.ts` (each shelter's own admin writes; another shelter's admin, a support view and every other principal are refused), and `allowlist-removed.test.ts`. |
| 8 | **Both ways of browsing (list, one-by-one) show everyone** *(retired 2026-11-02, owner: the swipe deck was removed; no live text states this any more)* - it described the adopter-facing mechanics of the deck to the shelter reading about it, so it has no subject left. The seen-set paragraph («Не зараз» / «Написати» memory, `whatHappensToAnimals` ¶3) and the list-vs-deck opening sentence are gone from `packages/i18n/src/messages/uk.ts`, and `copy-status.test.ts` pins their absence (no «по одній», no «Не зараз»). `/tvaryny/gortaty` now 308-redirects to `/tvaryny` (`apps/web/next.config.ts`). History for the record: the claim was restored 2026-10-06 (R4-1, Oleksii's own Ukrainian), narrowed 2026-10-26 (GV3-Q3) when the gallery redesign unlinked the deck, and the deck was removed 2026-11-02. What stays true without any copy: pausing a shelter (K4) hides its animals from the list, the shelter's own choice about its own cards (Q9, Oleksii: no copy change). | `whatHappensToAnimals` | Retired. It binds again only if a one-by-one mode or any per-device skip memory is reintroduced: then the promise that nothing is hidden from the person except what they hid themselves needs its copy and this row back, through the normal gate. Separately, `gallery.list` hiding any animal for a reason other than the shelter's own pause or the listing rules would contradict the list-shows-everyone behaviour the page's ordering paragraph (commitment 1) relies on. **One named exception (owner, 2026-11-24, verbatim: `"Fresh" = not stale (≤30 days), applied only inside «Зачекались», no toggle.`):** under `longest_waiting` the list and every count beside it leave out stale cards (`buildSortPredicate`); the default `freshest` sort still lists every card. |

---

## Where the gates are

- `pnpm check` - typecheck, lint, tests, `next build`, and the rendering harness.
- Branch protection on `main`: pull request required, CI must pass, no bypass. The agent
  pushes with your credentials, so bypass would apply to it too.
- A `PreToolUse` hook refuses pushes to protected branches. It is a convenience gate;
  GitHub's rule is the authority.
