# GDPR analysis - `/pro` and shelter-admin data

Written for Oleksii's 2026-10-24 launch-gate brief ("a GDPR check of `/pro` and the
shelter-admin data... what data, why, how long, the legal basis, what `/pro` says, and
the gaps"). Research and analysis only — every fix below that touches a public claim or
a compliance posture is flagged as his decision, not built here. Not legal advice; where
a question turns on a genuine judgment call (is X "strictly necessary", is Y's retention
"no longer than necessary"), that's named as a judgment call, not resolved as fact.

**Revised twice after review found real factual errors** in the data inventory and a
citation - fixed in place below rather than silently, since a document whose whole point is
accuracy shouldn't hide that it was wrong. Full history is in this file's own git log and
the PR's review files, not restated here.

## 1. Why GDPR applies here at all

The product's users (adopters, shelters) are mostly in Ukraine, which is not in the EU/EEA.
That alone wouldn't trigger GDPR on its own. **`docs/stack-decision.md`'s own existing
framing (§6, "Hosting and infrastructure") already anticipates this via Art. 3(2)** - GDPR
applies extraterritorially "the moment you serve Polish adopters." That's a real, but
conditional, basis: it depends on actually having EU-based adopters.

**A second basis wouldn't depend on who the adopters are: GDPR Art. 3(1) applies GDPR to
any controller established in the Union, for processing carried out in the context of that
establishment's activities – regardless of where the data subjects are.** Oleksii is the
controller (he decides what data is collected and why; there is no separate company). Where
the controller is established is not stated in this repo, so this analysis doesn't decide
whether Art. 3(1) applies; that is the controller's fact to confirm, not one to infer here.
The fixes below (a controller identity, a lawful basis per purpose, data subject rights) are
ordinary controller obligations either way, and this analysis treats them as mandatory now
rather than waiting on Art. 3(2)'s audience-dependent test, since there's no verified fact in
this repo about actual EU-resident adopters yet.

**Ukrainian law's own view, for data mostly about Ukrainian residents stored in the EU:**
`docs/stack-decision.md` §6 already verified Ukraine has no data-localisation mandate for
private-sector personal data, and Law 2297-VI Art. 29 treats transfers to EEA states as going
to an adequate-protection jurisdiction. So there's no Ukrainian-law obstacle to the
Neon-in-Frankfurt setup this project already has – the open questions below are all on the
GDPR side.

## 2. Data inventory

### Adopters (anonymous, device-bound - no Better Auth yet, that's M8)

| What | Where | Why | Retention | Likely legal basis |
|---|---|---|---|---|
| `sessions` (token hash, `adopter_id`, `created_at`, `last_seen_at`) - the token itself is a SHA-256 hash of a server-issued, ≥256-bit random value (CLAUDE.md decision #13) | Postgres (Neon, Frankfurt) | Lets the site remember what this device has already revealed, across visits | **Deleted on a schedule since S3 (audit F6, 2026-10-29).** A row past the 30-day absolute or 7-day idle limit is deleted by the 6-hourly clean-up cron (`/api/cron/auth-cleanup`, `sessionRepo.deleteLapsed`), using the same limits `validateSession` refuses by (`ADOPTER_SESSION_POLICY`, `packages/db/src/repos/session-repo.ts`) – so within about 12 hours of lapsing, allowing for one skipped run, unless a backlog exceeds the 5,000-row batch each run takes. Still also deleted at once when its cookie comes back past a limit | Legitimate interest (Art. 6(1)(f)), arguably - remembering which contacts a visitor has opened is the product's one adopter-visible mechanism; **whether the cookie needs ePrivacy consent at all is a live judgment call**, see G7 |
| `adopters` (one row per `sessions` row, device-bound, carries `device_session_id`) | Postgres | Identity the rest of this table hangs off | **Since S3 (audit F6, 2026-10-29), deleted by the same cron only when nothing hangs off it:** an anonymous adopter more than 31 days old (its one session's 30-day cap plus a day) with no session and no reveal (`adopterRepo.deleteOrphaned`, 5,000 a run). **An adopter with a reveal is kept until its last reveal passes 90 days** (2026-11-20, G3 closed): the same cron run that deletes that reveal deletes the adopter, so at most about 120 days after it was created (a reveal can only be made within its session's 30 days). `demo:remove` still never removes adopters | Same basis |
| `reveals` (adopter_id, animal_id, shelter_id, revealed_at, shelter_snapshot, animal_snapshot) | Postgres | Lets `animals.reveal` be idempotent (don't re-charge a rate-limit unit for the same shelter); historical record of who was shown what shelter contact | **Deleted 90 days after `revealed_at`** (owner, 2026-11-20, privacy policy D2; G3 closed): the 6-hourly clean-up cron (`revealRepo.deleteExpired`, `REVEAL_RETENTION_DAYS`, 5,000 a run) deletes it within about 12 hours of passing 90 days, allowing for one skipped run. Never updated before then (decision #9); `demo:remove --shelter` and the operator's «Видалити притулок» (2026-11-20) also delete the reveals on a removed shelter's animals and to it; the adopter rows they leave without a reveal go with the orphaned-adopter sweep. `shelter_snapshot`/`animal_snapshot` freeze the shelter's name/contact/exact address/animal facts *as revealed*, so this is also the one place a shelter's now-changed contact details stay recorded against a specific adopter, for those 90 days | Legitimate interest (abuse prevention via idempotency) for the fact of the reveal; the snapshot's retention is now bounded at 90 days (G3) |
| Saved list (which animals a visitor has bookmarked) | **Not server-side at all** - `localStorage`, this browser only. `animals.cardsByIds`'s batch read is a `credentials: 'omit'` POST, no cookie, and the server doesn't log or store which ids were asked for | n/a - client state | n/a - never reaches the server as a record | n/a - nothing to have a legal basis for |
| Per-IP rate-limit keys (`ip:` + HMAC-SHA256 under `RATE_LIMIT_KEY_SECRET` - never the raw address itself) | Upstash Redis (`eu-central-1`, Frankfurt) | Abuse/scraping prevention (per-IP throttling on the gallery, reveals, kabinet routes) | Short TTLs only: ~2 minutes (kabinet per-IP), ~2 hours (sign-in per-IP and the typed-address key) - `@upstash/ratelimit`'s sliding-window `PEXPIRE` | Legitimate interest (Art. 6(1)(f), security/anti-abuse - one of GDPR's own listed examples of a likely legitimate interest, Recital 49) |
| Vercel Analytics / Speed Insights | Vercel's own infrastructure, not this app's database | Aggregate traffic/performance numbers; since 2026-12-28 also one custom event, `kabinet_installed`, when a browser reports the kabinet installed as an app. The app adds no properties; Vercel's script adds the page URL (cut to `/kabinet` in `analytics-url.ts`, since an animal's id would lead to one shelter), the route template (`/kabinet/tvaryny/[id]`) and an external `document.referrer`, which `beforeSend` cannot remove | Vercel's own retention (not controlled by this app) | **Cookieless** (`SiteAnalytics.tsx`'s own comment) - Vercel's documented approach avoids a persistent per-visitor identifier, which is the usual basis for treating this kind of aggregate, non-tracking analytics as not needing consent under ePrivacy. Worth confirming this is still true of the current `@vercel/analytics` version rather than assumed, see G6 |

**2026-12-28 (owner): the kabinet's install row keeps one `localStorage` value, `kabinet-install`** (the date of «Не зараз», or `installed`), in this browser only, so the row stays away; it never reaches the server.

**2026-11-03 (owner): the `swipes` table is dropped (migration 0022) with the swipe deck, so one less table holds adopter activity.** What remains per adopter is `sessions`, `adopters` and `reveals`; the table's rows are gone with it, not archived.

**A fact worth being precise about:** an anonymous device-session hash with no name, email or
phone attached is still very likely "personal data" under GDPR. Recital 30 names online
identifiers (device IDs, cookies) as personal data when they can be linked to a natural person,
directly or indirectly - and combined with reveal behaviour tied to one device over time,
this is squarely the kind of pseudonymous-but-identifiable data GDPR Art. 4(1) and Recital 26
cover. "No PII" is not the same claim as "not personal data."

### Shelter admins (named individuals, Better Auth)

`uk.about.data` (its substance walked paragraph by paragraph in §3) was first verified against code in the 2026-10-14
session that wrote it (`docs/decisions-inbox.md` rows EM-T17/EM-Q11). Re-checked against the
schema again this pass, which found two real gaps the earlier verification didn't cover
(G4's departed-admin case, below) because `about.data` never claimed anything about them
one way or the other:

| What | Where | Why | Retention | Likely legal basis |
|---|---|---|---|---|
| Name, email (`auth_user`) | Postgres | Sending invites, sign-in links, reset links, password-change notices, and notices of verification decisions and donation links and the weekly «непідтверджені картки» reminder (shelter admins), or of a shelter's request (the operator) | **Not deleted on its own** - only when the whole shelter record is removed (`demo:remove --shelter`, or the operator's «Видалити притулок» since 2026-11-20, which erases its admins' and invitees' accounts through the shared erasure mechanism unless the invariant protects them: another membership, an operator grant, or a live invitation elsewhere). **A narrower case is a real gap, not covered by that:** an admin *removed from* a shelter that keeps operating (`registry.admins.remove`) keeps their `auth_user`/`auth_account` rows - the only cleanup path, `cleanUpInvitedUsers`, only ever deletes a user who was invited and **never signed in even once** (`isNull(invitationCreatedUsers.firstSessionAt)` in `kabinet-invited-users-repo.ts`), which by construction excludes anyone who actually used the account. See G4 | Contract/legitimate interest while the membership exists; unclear once it's ended, see G4 |
| Password hash (scrypt, `auth_account`) | Postgres | Sign-in | Same as above | Contract |
| `user_agent` (`auth_session`) | Postgres | No longer stored (D6, closed by PR #558): a `databaseHooks.session.create.before` hook writes null for every new session - see G5 | Rows created before the deploy keep theirs until the session lapses (at most 90 days), then are deleted with it by the 6-hourly clean-up | Not stored, so nothing to state - see G5 |
| IP address | **Not stored in Postgres** (`disableIpTracking: true`, `ip_address = ''`) | - | n/a in the DB | An IP never reaches Upstash in raw form either - only as an HMAC-SHA256 output under `RATE_LIMIT_KEY_SECRET` - and it does reach Vercel's own edge logs (outside this app's control, per his own EM-L1 scoping) |
| Typed sign-in addresses with no matching account | `auth_verification` | Rate-limiting / sign-in flow | 15-minute TTL, swept by the same 6-hourly cron, 12h15m worst case (same figure as above) | Legitimate interest |
| Shelter history (`shelter_history`) | Postgres | Audit trail of the shelter's own kabinet writes | **Deleted only with the shelter record.** Carries no *adopter* data by design (`history-no-engagement.test.ts`) - but it does carry an admin's email at the moment they joined or were removed (`admin_joined`/`admin_removed` entries, `packages/domain/src/shelters/history.ts`), **stored at that moment and never updated or removed afterward**, even if that same admin is later removed from the shelter. See G4 | Legitimate interest/contract |
| Notification send log (`notification_sends`, migration 0025) | Postgres | Sending each notification email at most once and retrying a failed one once: the dedup key, the kind of mail, the shelter id, the recipient's **user id** (not the address), a status, an attempt count and two timestamps. **No address, no mail text, no adopter data.** The mails themselves go through the processor already listed for kabinet email (G2); this table adds none | **90 days from creation, then deleted by the 6-hourly `auth-cleanup` cron** (`notificationSendsRepo.purgeOlderThan`, counted in its log line). On erasure of an account the `recipient_user_id` column is nulled (`ON DELETE SET NULL`), and the dedup keys (`h:{historyId}:{userHash}` for decisions, `rr:{shelterId}:{kyivDay}:{userHash}` and `dp:{shelterId}:{kyivDay}:{userHash}` for a review request and a proposed link, `el-end:{shelterId}:{since}:{userHash}`, `fr:{shelterId}:{isoWeek}:{userHash}` for the weekly reminder) carry only the first 16 hex characters of the SHA-256 of the user id, never the id. The hash is unsalted and can be recomputed from an id that `shelter_history` still holds (actor ids are `auth_user.id`, and `admin_joined` lines keep the address), so the row stays **pseudonymous until the 90-day purge**, not anonymous after an erasure; a keyed hash would need a secret and is the owner's call. Event mails and their retries share a daily cap (`NOTIFICATION_DAILY_EVENT_CAP`, default 300), counted from this table (first attempts by creation day, retries by the day they were made). The operator's switch for the weekly reminder is a nullable timestamp on `shelters` (`freshness_reminder_off_at`, with an operator-only history line): it holds no personal data. The shelter link is `SET NULL` too, so removing a shelter needs no change here. `db:full-reset` truncates it with the rest | Legitimate interest (service mail to an account holder about their own listing) |
| Support sessions (`support_sessions`, an operator's "view as this shelter" record) | Postgres | Audit of operator support access | **Never deleted, by approved design, not an oversight** - RS-Q0 ("Rows never deleted") and Oleksii's own DR-Q1(b), verbatim (`packages/db/src/demo-remove.ts`'s own comment): "Never delete support sessions; demo:remove refuses while any demo shelter has one. If the count on production isn't 0 when I run it, I decide again with the number in front of me." (That reserved re-decision is about running the removal script on production, not about this row's own retention - included for completeness, not glossed over.) Stronger than the rest of this table: a shelter with even one support session on record can't be removed by `demo:remove` at all - refused outright, not just left with a dangling row. Since migration 0029 (owner decision Q4 (B), 2026-11-18), a deleted self-registered application's or legacy invitation's (`invitations:legacy`) support sessions keep who viewed and when, but no longer which shelter: the rows stay, `shelter_id` nulled (`ON DELETE SET NULL`). The operator's «Видалити притулок» (2026-11-20) removes a shelter with support sessions the same way, unlike `demo:remove` | Legitimate interest |
| Deletion lines (`application_deletions`, migrations 0028 and 0032) | Postgres | One line per deleted application (D8) or operator-removed shelter («Видалити притулок», 2026-11-20): the shelter's random id, the reason, the time, and for `operator_removed` only the operator's own account id. No shelter name, no admin data | **Never deleted**: it is the record that a deletion happened. No foreign key, so it outlives the shelter it names | Legitimate interest (an audit of irreversible deletions) |
| Photos (kabinet uploads) | Cloudflare R2 | Animal listings | **Automatic since the R2 clean-up job (2026-10-25, Oleksii's R2-B1 design approval, `docs/decisions-inbox/feat-r2-photo-cleanup.md`): deleted once unreferenced (no `animals.photos` row names it) for ≥7 days** - matching Neon's point-in-time-restore window, a daily scheduled scan (`/api/cron/r2-cleanup`), the one named exception to K-Q2's "no code path that overwrites or deletes an existing object." The earlier by-hand Cloudflare deletion (P6-Q5) is retired (owner, 2026-11-10, PR #464): the job is the only path; a photo that must go is taken off the card and swept after the grace period, and a run over its cap goes through the `r2:cleanup` CLI. `reveals.animal_snapshot.primaryPhoto` is deliberately not counted as a reference (confirmed displayed nowhere today, `r2-cleanup-repo.ts`'s own trace); its `primaryPhoto` is nulled in the same run a photo it points at is actually deleted, so a dangling reference is never left behind | Not personal data about a natural person in the ordinary case (EXIF/metadata is stripped, the subject is an animal) - flagging as a judgment call rather than settled fact, since a photo could in principle include a person in frame; nobody's reviewed uploads for that |
| Photo sources and crop frames (crop frame, migration 0027) | Cloudflare R2, key `animals/<animalId>/<photoId>/source-<uuid>.webp`; Postgres `animal_photo_sources` (that key, the photo's key and animal id, the source's origin and pixel size, the frame in 1/10 000, a timestamp) | Cutting a photo's variants again when its shelter changes the crop frame in the kabinet | **Same as the variants.** The source sits directly under its photo's key, so the R2 clean-up job deletes it together with the variants once no `animals.photos` row has named that key for 7 days; the job never reads this table, so a row cannot keep an object alive (`photo-sources-repo.test.ts`). The row is deleted in the same statement that removes or replaces the photo (`writePhotosIf`), with its animal (`ON DELETE CASCADE`: a deleted draft, `demo:remove --shelter` or the operator's «Видалити притулок» when a shelter leaves) and by `db:full-reset`. The row names no person, so an account erasure has nothing to remove here | Same as photos. **Note:** a source is the whole uploaded photo (re-encoded WebP, at most 2000 px, metadata stripped, orientation applied), so whatever the crop leaves out of every public variant, a person at the edge of the picture included, is still stored. Its key is in no public view or API response (`photo-storage-key-scan.test.ts`) and is shown only in the owning shelter's kabinet, but the bucket is public: an unguessable key keeps it unlisted, not access control (owner's choice, crop-frame Q2) |
| Shelter logo (pet card PR 3a/3b/4) | Cloudflare R2, key `shelters/<shelterId>/logo/<id>` | The shelter's own profile and public cards | **Until replaced or removed, plus the same ≥7-day grace, through the same clean-up job** (PR 4 widens `referencedStorageKeys` to also read `shelters.logo`, and the bucket scan to also cover `shelters/*/logo/` keys specifically - never the rest of a shelter's own `shelters/` path, such as its verification evidence) - uploading a new logo (PR 3b) makes the old object's key unreferenced the same instant `shelters.logo` is overwritten, and it's swept on the same schedule as an animal photo. Removing the shelter removes `shelters.logo` with it, same mechanism | Organisation data in the ordinary case (a shelter's own mark/photo of its premises), but **may show a person** (a shelter's team photo used as its logo) - the same judgment call as the photos row above, not reviewed |

## 3. What `/pro` currently says (`uk.about.*` in `packages/i18n/src/messages/uk.ts`)

Five paragraphs under `about.data` (not four - corrected this pass, matching the actual
`\n\n`-separated count in the source, though `apps/web/src/app/pro/page.tsx`'s own comment
still says "four," left over from before the saved-list paragraph was added), plus
`about.analytics` and `about.contact`. Rather than paste a copy that will drift the moment
the source changes - and R4-2's held sentence is already due to change `about.analytics`
specifically - read `uk.about.*` directly for the live text; its substance, checked against
the code again this pass:

- **¶1 (shelter-owned data):** the shelter owns what it enters; exact address never shown
  publicly; a shelter can ask to have its record removed. Matches `PublicShelterSchema`'s
  `pick`-based stripping and `demo:remove --shelter`.
- **¶2 (kabinet access):** name/email for invites and links, a hash not the password, no IP
  storage, a 30-day/90-day session policy, typed addresses and expired sign-in records gone
  "протягом доби." The 30/90-day figures match `apps/web/src/kabinet/auth.ts`'s session
  config; "протягом доби" is the cron's own stated worst case of 12h15m, so the claim is
  true with room to spare, not tight against it.
- **¶3 (history):** every kabinet change recorded with who made it; nothing about adopters
  in it; deleted with the shelter record. True of the data `about.data` is describing -
  **but silent on the departed-admin case in G4**, which isn't a claim this paragraph makes
  false, just one it doesn't address at all.
- **¶4 (photos):** no location metadata; an uncropped copy of each photo is kept so it can be
  cropped again, also without metadata, and goes with the photo; removed photos stop showing,
  and their files are deleted automatically in about a week (the clean-up job's 7-day grace
  plus its daily run). Updated with the crop frame (2026-11-12), replacing "files deleted by
  hand on request", retired by PR #464.
- **¶5 (saved list):** `localStorage` only, no cookie on the batch read, nothing logged
  about which ids were asked for.

**Everything in `about.data` checks out against the code.** It says nothing at all about
adopter data beyond the held R4-2 sentence (the one-cookie disclosure, which went live with
launch step 14, PR #448, 2026-11-09; at the time of this analysis it was held as
`PENDING_R4_2_ANALYTICS_SENTENCE`), nothing
about processors, nothing about a legal basis, and nothing about how to exercise a
data-subject right.

## 4. Gaps

Ranked by what's missing versus what's just informally rather than formally stated - not by
GDPR fine-risk, which isn't mine to assess.

**G1 - No formal privacy policy exists, only `/pro`'s informal prose.** `/pro` reads as "an
honest page about what the site does," not as a GDPR Art. 13/14 notice. It's missing, at
minimum: the controller's identity and contact in the Art. 13(1)(a) sense (a name and a way to
reach them beyond an email address - no registered business name or address appears anywhere
in the product), the legal basis for each processing purpose, data subject rights (access,
erasure, portability, objection, and the right to lodge a complaint with a supervisory
authority), and international transfer disclosure (processors in the US - see G2). This is
scoped as its own deliverable in `docs/build-plan.md` Phase H5 ("privacy policy (GDPR), consent
handling"); the brief that asked for this analysis is effectively pulling H5's audit forward,
not its build.

**G2 - Processors with US data storage aren't disclosed anywhere, and no SCC/DPA status is
recorded. Closed 2026-11-20** (owner, verified in each dashboard): the Upstash region conflict
is resolved and every processor's DPA is recorded below. What remains is naming them in the
privacy policy (fix 1).

Regions:
- **Vercel functions:** `fra1` (Frankfurt).
- **Neon:** `aws-eu-central-1` (Frankfurt), Launch plan, provisioned through the Vercel
  Marketplace.
- **Upstash** (rate-limit keys): `eu-central-1` (Frankfurt). Owner, verbatim: "moved today.
  New store opika-ratelimit-eu in eu-central-1 (Frankfurt), connected to opika-web for
  Production and Preview with the same KV_* env var names; the old us-east-1 store is
  disconnected and deleted; production redeployed. (The old store used 211k of 500k free
  commands this month.)"
- **Cloudflare R2** (`opika-photos`): location hint EEUR. A hint is best effort, not the `eu`
  jurisdiction, so the data is mostly in Europe; the policy says «переважно в Європі» (owner
  decision).
- **Resend:** both sending domains in `eu-west-1` (Ireland), open and click tracking off.
  Sending logs may be kept in the US (EM-F3).
- **Sentry:** EU region (`de.sentry.io`); "Prevent storing of IP addresses" is on at
  organisation level, default scrubbers on.

DPAs:

| Processor | DPA | How it binds |
|---|---|---|
| Vercel | https://vercel.com/legal/dpa | Automatic, Terms §11.1 |
| Cloudflare | https://www.cloudflare.com/cloudflare-customer-dpa/ | Automatic, Self-Serve Agreement §6.1 |
| Resend | https://resend.com/legal/dpa | Automatic on acceptance of its terms |
| Upstash | https://upstash.com/trust/dpa.pdf | Incorporated into its ToS |
| Neon (Databricks, Inc. / Neon, LLC) | https://neon.com/platform-terms → Databricks MCSA §1.1.4.1, which incorporates databricks.com/legal/dpa | Binds on use for self-service plans. The processor is Databricks/Neon, not Vercel: Vercel's Marketplace terms say the customer contracts with the vendor directly |
| Sentry | https://sentry.io/legal/dpa/ | Not automatic; accepted by the owner on 2026-11-20 in Organization Settings › Legal & Compliance |

All six include the 2021/914 SCCs, and all six state EU-US Data Privacy Framework compliance.

*The original gap, for the record:* Resend's and Upstash's data-processing terms were
referenced nowhere in the repo, and RL-4 (2026-10-06) had put the Upstash store in `iad1`
(US East) to match a Vercel function region that `vercel.json` had already moved to `fra1`
on 2026-09-09 (`61183b2`).

**G3 - No retention policy tied to an adopter's own age or inactivity. Closed 2026-11-20** by
the reveal-retention PR. Owner, privacy policy D2, verbatim: "D2: 90 days. Small PR: delete
reveals (and orphaned adopters rows) older than 90 days in the 6-hourly cron; smoke sitting +
reviewer. Policy text uses {revealDays}=90." The cron now deletes reveals 90 days after
`revealed_at`, then the adopters they alone kept, in the same run (§2). The original gap
follows for the record. Not every category
in this doc has a stated window - `shelter_history` and `support_sessions` in §2 are
deliberately permanent, by his own decision, not gaps - but none of the adopter-side
`sessions`, `adopters` and `reveals` rows has *any* cleanup tied to the adopter's
own age or inactivity, beyond the narrow, incidental case of the whole owning shelter being
removed. `validateSession`'s own policy kills a session
at `min(createdAt + 30 days, lastSeenAt + 7 days)`, and once it's dead `session.bootstrap`
mints a *new* adopter identity rather than reviving the old one - so a session's rows can
never again serve the purpose they were kept for, no later than 30 days after it was created,
and as soon as 7 days after its last use if it went idle first. The actual gap is that nothing
deletes the *rows* once that purpose has lapsed; GDPR's storage-limitation principle
(Art. 5(1)(e)) is about the data outliving its purpose, and here that's concrete and
measurable against the formula above, not merely "no number was ever chosen."
*Narrowed by S3 (audit F6, 2026-10-29):* lapsed `sessions` rows and adopters with nothing
attached are now deleted on the cron's schedule (§2). *Closed 2026-11-20:* `reveals` go 90
days after `revealed_at`, and the `adopters` rows they kept go with the last of them.

**G4 - No mechanism for a data subject rights request, and one structural case that today's
tooling can't close at all.**
- **For an adopter:** nothing documents `hello@opika.org.ua` as an intake channel for this,
  and answering "delete everything about adopter X" would mean identifying them by their
  cookie value or device-session hash - which is itself worth flagging rather than treating
  as a solved mechanism: asking someone to paste a live session credential into a support
  email is the same class of risk `docs/onboarding-a-shelter.md`'s own "Debugging sign-in"
  section already warns about for kabinet sessions, now in a channel with no redaction
  habit built around it. **The runbook isn't a one-line delete either.** `reveals` and `sessions` both reference
  `adopters.id` with Postgres's default `NO ACTION` foreign-key behaviour (no `onDelete`
  clause in either schema file), so a bare `DELETE FROM adopters` fails with a
  constraint violation; the two child tables have to be deleted first, in that order
  relative to the parent, not just "the adopters row plus its reveals."
- **For a shelter admin removed from a shelter that keeps operating:** there is currently no
  path at all, not just an undocumented one. `cleanUpInvitedUsers`'s `cleanupCandidates`
  query only matches a user with no session ever recorded (`isNull(firstSessionAt)`), so a
  real admin who signed in and worked, then was removed, keeps their `auth_user`/
  `auth_account` rows indefinitely, and their email stays in that shelter's `shelter_history`
  forever (`admin_removed` entries store the email at the moment of removal, never updated).
  The same history also keeps `admin_invited`/`admin_invitation_resent` entries
  (`packages/domain/src/shelters/history.ts`), which can name someone who was invited and
  **never even joined** - a narrower case than G4's main one, but the same underlying gap.
  Closing this needs either a new deletion path or a documented decision that the history
  entry is a legitimate-interest audit record that outlives the membership - currently
  neither has been decided.

**G5 - `auth_session.user_agent`: closed by PR #558 (the user agent is no longer stored).** KH-Q6
had kept it; Oleksii reversed that on 2026-11-20: "D6: drop privacy.kabinet.userAgent. Separate
small PR: stop storing the session user agent if Better Auth allows it without patching;
otherwise report." Better Auth 1.7.26 allows it through the documented
`databaseHooks.session.create.before`, which now writes null, and `/pro`'s browser-record
sentence is gone. Rows created before the deploy keep their user agent until the session lapses,
within 90 days, and are then deleted with it.

**G6 - Vercel Analytics' "cookieless" claim should be reconfirmed against the current package
version before it's relied on in a formal policy**, rather than carried forward from the
comment in `SiteAnalytics.tsx`. Not independently verified against `@vercel/analytics`'s
current behaviour this pass - the in-repo comment is the only source, and a formal privacy
policy repeating it as fact deserves its own check.

**G7 (a judgment call, not a gap per se) - whether the adopter's one session cookie needs
ePrivacy consent at all.** ePrivacy's Art. 5(3) exempts cookies "strictly necessary... to
provide [a service]... explicitly requested by the subscriber or user." The cookie serves two
purposes, not one, and they don't argue the same way: the deck's "don't re-show what I
already acted on" memory is the weaker case (a list view works without it); the *reveal*
side - not re-charging a rate-limit unit for a shelter already revealed to this same
visitor - is a stronger "strictly necessary" candidate, since it's an abuse-prevention
mechanism closer to what Recital 47's own anti-fraud framing describes, not a convenience
feature. This determines whether a consent banner is needed for that one cookie or not, and
it's a real judgment call rather than something code can resolve - flagging both sides
rather than picking one.

## 5. Proposed fixes (not built - Oleksii's to decide, prioritise, or reject)

None of these touch code without his go-ahead; several are pure-copy or pure-policy
decisions (`docs/standing-constraints.md`'s Ukrainian-copy and public-claim gates apply).

1. **Write a real privacy-policy page** (Phase H5, pulled forward): controller identity,
   purposes, legal bases, retention per category (this doc's §2 table is the starting
   inventory), processor list with their locations, data subject rights and how to exercise
   them, supervisory-authority complaint right. This is the one item that actually closes G1,
   and it's a genuinely new page, not an edit to `/pro`.
2. **Done 2026-11-20 (90 days, see G3).** **Decide a retention window for `adopters`/`sessions`/`reveals`** (closes G3) -
   e.g., a scheduled sweep deleting rows whose owning session has been expired for some
   stated grace period, alongside the existing auth-cleanup cron. A product decision (how
   long is "necessary" for a returning visitor's reveals to keep working across a plausible return
   visit) before it's a build, and the deletion order from G4 applies here too.
3. **Done 2026-11-20 (see G2).** The Upstash store is in `eu-central-1` (Frankfurt), and
   every processor's DPA and SCC coverage is recorded in G2, Sentry's accepted by the owner
   that day. Naming them in the privacy policy is part of #1.
4. **Define a data-subject-request procedure** covering both the adopter case and the
   departed-shelter-admin case in G4. For the adopter case, the *deletion itself* is just
   three statements in FK order (already worked out in G4) - what's still missing is intake
   and identification: a documented channel, and a safer way to identify the requester than
   asking them to paste a live session credential. For the departed-admin case there's a
   real decision first, not just paperwork - three options:

   **Option A - Full erasure on removal.** `registry.admins.remove` deletes the departed
   admin's `auth_user`/`auth_account` rows outright (once they hold no other shelter
   membership), and scrubs the `email` field on their shelter's `admin_joined`/
   `admin_invited`/`admin_invitation_resent`/`admin_removed` history entries to a fixed
   placeholder at the same moment. *Deleted:* the account rows, immediately. *Kept,
   anonymised:* the history entries themselves (who did what, when, by which moderator) -
   forever, same as every other history entry, but with no email in them. *Cost:* the one
   real complication is that `shelter_history` is explicitly designed as append-only
   (`packages/db/src/schema/shelter-history.ts`'s own doc comment: "A shelter's append-only
   history"); this is the one case where an entry would need an in-place edit after the
   fact, which is new.

   **Option B - Erasure on removal, time-boxed retention of the email in history.** Same
   immediate account-row deletion as A, but the history entries keep the real email for a
   stated grace period (e.g. 12 months - long enough to investigate a dispute that surfaces
   shortly after someone leaves), after which a scheduled job redacts it, the same shape as
   the existing auth-cleanup cron. *Deleted:* account rows, immediately. *Kept, unredacted,
   for N months:* the history email. *Anonymised after that:* same placeholder as A. *Cost:*
   a new scheduled job, on top of A's history-editing problem.

   **Option C - No deletion of the history email at all, as a documented position, not an
   oversight.** Decide and record in the forthcoming privacy policy that a shelter's own
   audit trail of who acted on its account is a legitimate interest that outlives an
   individual's membership - the same basis `shelter_history` already uses for everything
   else, and the same shape as an employer's own personnel/access-log retention after
   someone leaves a role. *Deleted:* the account rows only (no reason to keep login
   credentials for someone who can no longer sign in). *Kept, not anonymised, same lifespan
   as the rest of `shelter_history`:* the email in every entry, until the shelter itself is
   removed. *Cost:* none in code; the cost is in not calling this "closed" from a strict
   right-to-erasure reading - it's a legitimate-interest balancing call, which is a real
   GDPR concept but one a controller has to actually weigh and document, not assume.

   **My recommendation: A.** It gets the actual erasure GDPR's right-to-erasure provision
   (Art. 17) is about, costs one history-editing mechanism (not a new scheduled job like B),
   and doesn't ask a future reader of the privacy policy to accept a balancing argument (C)
   for data that's easy enough to actually remove. But this is squarely his call - it's a
   product/legal decision, not an implementation detail.

   **Decided, 2026-10-24: A.** Oleksii, verbatim: "GDPR departed-admin erasure: A. Delete the
   account (when it has no other membership) and scrub the email in that shelter's admin
   history entries to the placeholder, at the moment of removal. Tier 1. Document it in the
   privacy text and docs/gdpr-analysis.md."

   **Widened the same day**, from the first build's own word-for-word check of the `/pro`
   sentence against the code (finding 2 - a withdrawn or expired-and-never-accepted invitation
   deleted its account without scrubbing its history). Oleksii, verbatim: "Withdrawn and
   expired invitations: fix the code. Rule: whenever an admin's or invitee's account is
   deleted, by any path (registry.admins.remove, withdrawing a pending invitation,
   cleanUpInvitedUsers for expired never-accepted invites, or anything else that deletes such
   a user), their email is scrubbed from that shelter's history entries in the same transaction
   as the deletion. One shared mechanism, not three copies. Tests for each path. A structural
   check fails if a new user-deletion path appears without the scrub. Tier 1, in the same GDPR
   PR."

   **Built, Tier 1:** `eraseUsersAndScrubHistory` (`packages/db/src/repos/admin-erasure-repo.ts`),
   one statement, three CTEs - the `auth_user` delete, a join from the deleted user(s) back to
   every shelter their email was ever invited to (`auth_invitation` joined by **email**, not
   `invitation_created_users`'s own user→invitation link - see below), and the
   `shelter_history` email scrub, conditional on the delete. Both or neither: a user who turns
   out to hold another membership, a `super_admin` grant or a support session gets neither
   half. Two real call sites, both now routed through it: `registry.admins.remove` (an
   accepted member, via `eraseOneUserIf`) and `kabinetInvitedUsersRepo.deleteCandidates` (a
   withdrawn-pending or expired-never-accepted invite - called both from
   `registry.admins.remove`'s own clean-up and the standalone `admin:sweep-invites`). A third
   call site since 2026-11-20 is the operator's «Видалити притулок»
   (`applicationDeletionRepo.deleteShelterByOperator`): it runs the same statement
   (`erasureStatement`) inside its batch, over the shelter's admins, registrant and invitees,
   with the same invariant (`erasableAmong`, `erasableIf` for several users). Another
   deletion site, `demo-remove.ts`, is a named exception: it deletes the whole `shelter_history`
   row alongside the demo/rehearsal shelter itself, so there is no stale row left to scrub.
   `auth-user-deletion-scan.test.ts` enforces this is the complete list - a new
   `auth_user`-deleting call site anywhere else in `packages/db/src` fails that test by name
   and line until it either routes through the shared mechanism or is added there with a
   reasoned exception. The placeholder is `ERASED_ADMIN_EMAIL`
   (`packages/domain/src/shelters/history.ts`, `"removed@erased.invalid"` - RFC 2606's reserved
   TLD, and a real `z.email()` so the entry still parses).

   **A second code check, same day, caught by Oleksii's own word-for-word re-read of the
   sentence's new "not invited to it either" clause:** "when the account is finally deleted …
   the shared mechanism must scrub that email from every shelter's history entries for that
   user, A's included, not only the shelter that triggered the deletion." It didn't.
   `invitation_created_users.user_id` is a primary key - one row per account, fixed to
   whichever invitation *first* created it, because `kabinetInvitationRepo.invite` reuses an
   existing account on a second invite rather than writing a second row. An address invited to
   shelter A, dead, then invited to shelter B (the same account throughout) had its join
   resolve to A alone, regardless of which shelter's death actually triggered the eventual
   deletion. Fixed by joining `auth_invitation` on the deleted user's **email** instead -
   finds every invitation that address ever received, at every shelter, not just the first.
   Test: `kabinet-invitation-repo.test.ts`, "scrubs every shelter's history once the account is
   finally deleted, not only the one that triggered it" — invited to A and B, A's invite dies
   (not yet a candidate, B still live), B's invite then also dies (now deleted, both A's and
   B's history scrubbed in the same statement). Mutation-tested: reverting to the
   `invitation_created_users` join leaves this exact test red, naming A's email as still real.

   Mutation-tested overall: the shared mechanism itself (10 tests: eligible erasure, three
   ineligible cases, cross-shelter scoping, idempotency, the shelter-scoping join, a
   differently-cased address, and a second admin's untouched entries), the
   `registry.admins.remove` path at the handler level (the realistic, reachable case), the
   `deleteCandidates` path (2 tests: the expired-invite scrub, and that a still-signed-in
   user's history is never touched), and the multi-shelter case above.

   **A third review brief, same day, asked for normalised-address comparison specifically**
   (Oleksii: "The email join must compare normalised addresses, exactly as invitations and
   users store them (lowercase/trim). Test with a differently-cased address. It must only
   ever scrub entries belonging to the deleted account, and a test proves another person's
   entries with a different email stay untouched."). Both email comparisons inside
   `eraseUsersAndScrubHistory` (the `targets` join and the `scrubbed` match against the
   history entry's own stored email) now go through `lower()` on both sides, never a bare
   `=` - every write path already normalises first (`kabinetInvitationRepo.invite`,
   `admin.ts`'s `emailArg`), so this is the comparison's own guarantee of that, not trust that
   every future write path remembers to. Tested directly: "joins and scrubs on a
   differently-cased address, not a bare equality" (`admin-erasure-repo.test.ts`), mutation-
   tested by reverting to a bare `=` and confirming it goes red with `historyEntriesScrubbed:
   0`. Scoping proved by "scrubs only the deleted account's own entries, leaving another
   admin's email untouched" in the same file — a second admin, a different email, erasing one
   leaves the other's history and account alone.

   The same risk exists in `kabinet-invited-users-repo.ts`'s own "live invitation elsewhere"
   guard (`cleanupCandidates`/`deleteCandidates`, the clause the sentence's "і не запрошена до
   нього" names): it also compared `authInvitation.email` against `authUser.email` with a
   bare `=`. Fixed the same way, for the same reason - a case mismatch there is worse than in
   the scrub, since it would let an account be *deleted* despite a live invitation elsewhere,
   not merely leave a history row unscrubbed. Tested: "never takes a user with a live
   invitation elsewhere stored in a different case" (`kabinet-invitation-repo.test.ts`),
   mutation-tested by reverting one of the two `lower()` call sites and confirming the test
   goes red (the user wrongly appears as erasable). This is a builder decision, not something
   Oleksii's brief named directly - recorded under "Decisions taken" in the PR.

   **Decision 1 - keep the public sentence's single membership condition.** The code checks
   three things for `erasableIf` (no other shelter membership, not a `super_admin`, no
   support session as operator); the sentence states one ("if that address has no access to
   another shelter"). Oleksii's decision: keep the simple sentence. The other two guards are
   internal safety checks a real shelter admin can never actually trip, by construction
   elsewhere in this system: `registry.admins.invite` refuses to invite an operator's address
   at all (RG-T10), and support mode is reachable only by an operator acting as one - so a
   real shelter admin's account can never also be a `super_admin` or hold a support session.
   `erasableIf`'s own "no live invite elsewhere" guard is covered honestly instead - the
   sentence's final wording ("і не запрошена до нього") names it directly, closing what the
   first round of this check found missing.

   **A Tier 1 STOP, same day, pinned to `4412085` (the first PASS-pending head), found the
   sentence still false in two reachable states.** Finding 1 (blocker): `eraseUsersAndScrubHistory`
   never touched `auth_invitation.email`, so every invitation the deleted address was ever sent
   kept the real address in plain sight - "обліковий запис і адреса пошти видаляються" was false
   whenever an invitation row (dead or not) existed for that address, which is every real case.
   Finding 2 (blocker): `kabinetInvitedUsersRepo`'s clean-up only ever deleted a user with
   `firstSessionAt IS NULL` (RG-Q3's original condition), so an invitee who signed in even once
   - reachable, since Better Auth's magic link accepts any existing user, expired invitation or
   not - was never erased at all, contradicting "запрошення так і не прийняли … видаляються."
   A third, non-blocking finding: the auth-cleanup cron never ran the invite sweep, so a dormant
   shelter's dead invitee could wait indefinitely rather than being erased promptly. A fourth,
   also non-blocking: `NOT_ELSEWHERE_IN_USE`'s `super_admin` check had no `revokedAt` filter, so
   Decision 1's premise ("a real shelter admin can never also be a super_admin") is false for a
   *former* operator - reachable only by Oleksii's own account today.

   Oleksii's decisions on all four, verbatim:
   1. "A: scrub auth_invitation.email in the same statement as the rest. Test that no row
      anywhere still holds the address after the erasure (invitations, history, users)."
   2. "A, generalised: replace the trigger-specific conditions with one invariant: a
      non-operator account with no shelter membership and no live invitation is erased
      (account deleted, email scrubbed from every shelter's history and from invitations),
      whether or not it ever signed in. The three paths (removal, withdrawal, expiry) all just
      check this invariant through the shared mechanism. Update RG-Q3 accordingly, with my
      decision quoted. Tests include signing in after the invite expired → erased on the next
      sweep."
   3. "A: add the expired-invitation sweep to the existing auth clean-up schedule. A dormant
      shelter's dead invitee is erased without any kabinet action. Test it with fake timers."
   4. "The former operator: no code change. Document in docs/gdpr-analysis.md that an account
      with any operator grant, active or revoked, is outside this mechanism (operator audit
      trail), and that today that's only me."

   **Built.** `eraseUsersAndScrubHistory` gained a fourth CTE, `invitations_scrubbed`, scrubbing
   every `auth_invitation` row (any shelter, any status) whose email matches a deleted user's,
   independently of `targets`/`scrubbed` - so a dead invitation at a shelter with no matching
   history row is still scrubbed. `NOT_ELSEWHERE_IN_USE` and a new `noLiveInvitationElsewhere(now)`
   became the one shared invariant, exported as `erasableIf(userId, now)` (replacing the
   narrower `eraseOneUserIf`) and used identically by `registry.admins.remove`'s accepted-member
   path and `kabinetInvitedUsersRepo.cleanupCandidates`/`deleteCandidates` - the latter's
   `firstSessionAt`/`dead`-invitation-specific filters are gone entirely, since "no live
   invitation anywhere" already subsumes a user's own creating invitation being dead.
   `apps/web/src/kabinet/auth-cleanup.ts` (the existing 6-hourly sign-in clean-up cron) now also
   runs the invite sweep across every organisation, logging only a count
   (`erasedInvitedUsers`), same discipline as its existing "counts only, never an address" rule.
   Decision 4 needed no code change; documented here as the `NOT_ELSEWHERE_IN_USE` constant's
   own doc comment states it: any `super_admins` row, active or revoked, keeps an account
   outside this mechanism entirely - today that is only Oleksii's own operator account, which
   has never been invited as a shelter admin (RG-T10 prevents it) and so never reaches this path
   in practice.

   Mutation-tested: the invitations CTE (dropped to `WHERE FALSE`, and its own `lower()` dropped
   separately - both confirmed red against the differently-cased, scoping and "no row anywhere"
   tests); `erasableIf`'s live-invitation-elsewhere check (dropped to `TRUE`, confirmed red); the
   `firstSessionAt`-removal itself (reverted to the old `isNull(firstSessionAt)` gate on both
   `cleanupCandidates` and `deleteCandidates`, confirmed red on all three of the new sign-in
   tests); and the cron's sweep call (removed, confirmed red on the dormant-invitee test). A
   genuine test-fixture gap surfaced by the widened invariant, not a product bug: `registry.
   test.ts`'s `acceptedAdmin()` helper created a membership via a raw insert without flipping the
   invitation's own status to `accepted` (which the real accept flow does atomically) - so the
   fixture's own invitation looked, correctly, like a live invitation elsewhere once `erasableIf`
   started checking for one. Fixed by a small test-only `markInvitationAccepted` helper
   (`packages/db/src/test-utils/invitation-fixtures.ts`) rather than weakening the invariant.

   **Landed, not held.** `/pro` is a public page, under the strict copy gate
   (`docs/standing-constraints.md`), but this is Oleksii's own dictated Ukrainian, not copy
   this session invented. Re-checked word for word against the final, STOP-fixed code - see
   this row's own entry in `docs/decisions-inbox/gdpr-admin-erasure.md` for the outcome.
   `ADMIN_ERASURE_SENTENCE` (`packages/i18n/src/messages/uk.ts`) is appended directly into the
   live `uk.about.data` string, as its own paragraph between the kabinet-access one it continues
   and the history paragraph it's a specific case of - unlike `PENDING_R4_2_ANALYTICS_SENTENCE`,
   nothing gates this one off `/pro`.

   **A Tier 1 delta review, pinned to the STOP's fix (`abe951c`), returned PASS WITH NOTES.**
   Reproduced all five of the builder's mutation-test claims (each went red as described) plus
   two of its own, confirmed the real accept flow never leaves an accepted invitation `pending`
   (so the `markInvitationAccepted` fixture fix covers a test gap, not a hidden bug), and found
   no new blocker. Six non-blocking findings recorded in full in
   `docs/decisions-inbox/gdpr-admin-erasure.md`'s "Non-blocking follow-up notes" section, deferred
   to a later batch - except the one Oleksii named explicitly (below).

   **Oleksii's own real-Neon smoke, same day:** a fresh Neon child branch (`ep-weathered-base-
   b1q8ugg0`) ran the dry run (listed 1, his own test address), then `--apply` (erased 1), then a
   re-run (listed 0) - the 4-CTE statement ran cleanly over `neon-http`. Production
   (`ep-PRODUCTION`), dry run only: the same one test address, fine to erase; the cron
   does the actual erasure after merge.

   **His merge instruction, verbatim:** "Merge #198 after the >/>= boundary fix (one shared
   comparison for erasure and accept, a test at the exact expiry instant), on green CI, with no
   further smoke if that's all it changes." Built: `invitationNotExpiredAt(now)`
   (`packages/db/src/repos/invitation-liveness.ts`) - before this, `noLiveInvitationElsewhere`
   used a bare `expires_at > now` while the accept flow's own two live-invitation checks
   (`kabinet-invitation-accept-repo.ts`) used `>=`, so at the exact expiry instant a user could be
   a clean-up candidate while the accept would still succeed. While extracting the one shared
   function, two *more* sites with the identical gap were found -
   `kabinetInvitationRepo.roleOfAddress`'s "invited_elsewhere" refusal and `superAdminRepo.grant`'s
   "invited_admin" refusal, both guarding RG-T10's one-role-per-person rule with the same "is this
   invitation live" question — closed in the same change rather than left only partly shared, a
   builder decision beyond what he asked for. Tested at the exact expiry instant on the erasure
   side (`admin-erasure-repo.test.ts`); mutation-tested by reverting the shared helper's `>=` to
   `>` and confirming it turns *both* that test and the accept flow's own pre-existing boundary
   test ("accepts an invitation at its exact expiry instant") red from the single change -
   direct proof the comparison is now actually shared, not two copies that happen to agree today.
5. ~~State `auth_session.user_agent`'s purpose in `/pro`'s own copy~~ - superseded: G5 closed
   by PR #558 (the user agent is no longer stored, D6).
6. **Decide G7** - a consent mechanism for the one adopter cookie, or a recorded "strictly
   necessary" position covering both the deck and reveal purposes. Either is defensible;
   what isn't is leaving it undecided once a formal policy exists to make the omission
   conspicuous.
7. **Re-verify G6** before the privacy policy asserts it.

Sequencing: #1 first (the actual Phase H5 deliverable; #3/#6/#7 are inputs to it), #4 next
(it has a real decision buried in it, not just paperwork), #2 after that, #5 last (smallest,
no urgency).

## Verification note

Re-verify every number and mechanism named above against the live source before citing it
in an actual policy, rather than trusting this document's own prior pass.
