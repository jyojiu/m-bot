# TARS Edge — migration phase 1

This app runs independently from the Discord.js/PostgreSQL implementation in the same repo. It carries forward the proven Cloudflare experiment, with a new D1 schema for profiles and technical skills. The main bot and the existing experiment branch are not replaced. This is still single-tester staging, not a public production launch.

## Features

| Command | Purpose |
| --- | --- |
| /edge-ping | Signed HTTPS connectivity |
| /edge-status | D1, cron heartbeat and optional Groq configuration |
| /edge-ask | Coding questions, five requests per UTC day |
| /edge-reminder | One-time test DM (schedule/status/cancel) |
| /edge-start | Create or resume a developer profile; options can be filled progressively |
| /edge-profile | Private onboarding progress and preferences |
| /edge-settings | Change one or more profile preferences |
| /edge-skill | List, add/update or remove a self-reported skill |

Onboarding is complete when level, languages, interests, goals and daily learning minutes are filled. Years of experience is optional; timezone defaults to UTC and accepts IANA names such as Asia/Kolkata. The original profile fields are preserved conceptually, using SQLite columns rather than PostgreSQL arrays. A profile is required before tracking skills. Up to 20 active skills and 100 distinct skill keys are retained; deletion keeps a small tombstone to reject older replayed mutations. Skill levels are self-reported, not measured by assessments yet.

Each write is scoped by the signed Discord user ID. Newer profile writes win over older deliveries; clients should submit changes sequentially. The current allowlist is deliberately limited to one user, one guild and one dedicated test app. There is no production data import, no public registration (Phase 2 adds encrypted user-specific API keys).

## Deploy the staging Worker

From the repo root on Windows PowerShell, with clean Git status and Node 24+:

```powershell
git fetch origin
git switch feature/cloudflare-migration
git pull --ff-only origin feature/cloudflare-migration
cd apps/edge
node --test tests/*.test.mjs
npx wrangler@4 whoami
npx wrangler@4 d1 create tars-edge-migration
Copy-Item wrangler.jsonc.example wrangler.jsonc
code wrangler.jsonc
```

Use the new database UUID returned by the create command to replace the placeholder in wrangler.jsonc. Do NOT use the original experiment's D1 ID. If a resource named tars-edge-migration already exists, check ownership before continuing.

```powershell
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
```

The new Worker is named tars-edge-migration. Confirm its own /health returns service tars-edge-migration. Enable the following secrets on the new Worker using the prompted values (never put tokens in Git or chat):

```powershell
npx wrangler@4 secret put DISCORD_APPLICATION_ID
npx wrangler@4 secret put DISCORD_PUBLIC_KEY
npx wrangler@4 secret put DISCORD_BOT_TOKEN
npx wrangler@4 secret put TEST_GUILD_ID
npx wrangler@4 secret put TEST_USER_ID
npx wrangler@4 secret put GROQ_API_KEY
npx wrangler@4 secret put GROQ_MODEL
```

Groq is optional; use the model supported by your account. Use the dedicated testing Discord app, never the main TARS application. You may reuse the previously tested app, but Discord can have only one HTTP interaction endpoint at a time. Cancel any outstanding /edge-reminder on the original endpoint first. Then change ONLY the test app's endpoint to the new Worker URL + /interactions. Keep the original URL handy for rollback. A separate third Discord app also works if you prefer complete test isolation.

For registration, copy .dev.vars.example to .dev.vars and set the test app ID, token and guild ID. Add CONFIRM_DEDICATED_TEST_APP="YES". If reusing the previously tested app, you can copy these private values from the previous local experiment configuration. Do not commit the file. Run:

```powershell
node register-commands.mjs
```

The script validates the token's application ID and upserts the registered guild commands individually. It does not globally register or bulk-delete other commands.

## Live acceptance checks

1. /edge-ping, /edge-status, /edge-ask and /edge-reminder still work.
2. /edge-start with level and languages only reports incomplete.
3. /edge-start again with interests, goals, daily minutes and timezone reports complete.
4. /edge-profile shows both sets of values; /edge-settings changes only the supplied field.
5. /edge-skill action:Add or update name:Java level:Intermediate; list it, update it, then remove it.
6. A non-allowlisted test account should receive a private denial without data access.
7. Inspect the Worker dashboard for errors, CPU time, D1 and request usage.

Rollback: restore the original test app's /interactions URL. The four original commands still work. The four new profile commands remain registered but won't function on the old Worker; if necessary remove only these new guild commands through the test app's API, not global commands. Do not delete any production resources. If no longer using staging, remove its Cron Trigger or delete the staging Worker and isolated D1 database after exporting any desired test data.

## Test and limitations

Run node --test tests/*.test.mjs. Tests use local Node WebCrypto, real SQLite via a D1-compatible adapter and mocked Discord/Groq HTTP, not live Cloudflare. Free Workers CPU limits and D1 quotas still need live validation. Reminder delivery is best effort and ambiguous sends are not retried. Running two Workers' minute Cron Triggers increases usage; keep an eye on quotas.

Migration next: multi-provider encrypted AI configuration, then learning and assessments, reminders and revision, coding sheets/platforms, rewards and community, interviews. Review each original command and data model before porting. Existing PostgreSQL users and their data remain untouched.

References: [Discord interactions](https://discord.com/developers/docs/interactions/receiving-and-responding), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/), [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/).

## Phase 2 — AI configurations and optional conversation history

Upgrade the **existing migration Worker and D1 database**; do not create another database or replace your local wrangler.jsonc.

```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
node register-commands.mjs
```

Before saving a user configuration, create a 256-bit master key as a Cloudflare secret named AI_ENCRYPTION_KEY. Generate 32 random bytes once (64 hex digits); keep the value in a secure password manager if recovery is needed. Enter it privately at the prompt. Never commit or share it. Changing or losing this secret makes existing encrypted configurations unreadable; this stage does not yet implement key rotation. The existing Groq fallback works without this master key.

```powershell
npx wrangler@4 secret put AI_ENCRYPTION_KEY
```

Use /edge-ai action:setup to open the Discord modal. Enter a short unique name, provider (groq, openai, anthropic or gemini), the provider's exact chat-capable model ID and a dedicated limited API key. The modal is not a chat message, but Discord, the client and Worker handle the input in transit and the text field is not password-masked. Do not use high-privilege or long-lived keys. Keys are encrypted with AES-256-GCM and a unique random IV, with owner, config identity, provider and model bound as authenticated data. Secrets are never echoed or logged by this code. Fixed HTTPS endpoints and disabled redirects prevent custom endpoint credential forwarding.

Then test and select:

- /edge-ai action:test name:your-name (a real provider request, may consume its quota)
- /edge-ai action:select name:your-name
- /edge-ai action:list
- /edge-ask question:Explain the difference between a stack and a queue.
- /edge-ai action:disable or enable (controls AI usage)
- /edge-ai action:fallback (explicitly return to the existing Worker Groq secrets)
- /edge-ai action:remove name:your-name (delete the saved key; selected configurations are disabled on removal; revoke the provider key separately if desired)
- /edge-ai action:history-on, history-off, history-clear

History is off by default. When enabled, D1 keeps up to three question/answer exchanges in plaintext and sends those exchanges to the currently chosen provider on the next request. Do not enter confidential or personal information. Changing provider, disabling AI, removing a selected configuration, or clearing history removes the active history. A concurrent request may still finish with context it already loaded; the revision check prevents a stale response from restoring cleared history. Clearing active D1 rows does not erase Discord messages, provider logs or database backups. Configurations are limited to five per tester; the five-per-UTC-day request budget is shared by connection tests and questions. Save different model/key settings under a new configuration or remove and recreate the old one; in-place editing and key rotation are deferred. Providers and models may have separate billing/quotas, so choose explicitly and use a free or capped key.

Phase 2 tests simulate providers and signed Discord modals; only the existing Groq fallback has previously been live-tested. Other provider APIs, actual model availability, the modal UI, Worker CPU usage and live migration still require verification. The allowlist remains single-user/single-guild. Production data and broader onboarding are unchanged.

## Phase 3 — Adaptive learning and practice

Upgrade the same migration Worker and database:

```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
node register-commands.mjs
```

No new secrets, Discord app, or Cloudflare resources are needed.

- /edge-roadmap action:create goal:DSA fundamentals weeks:4 minutes:90: generate a personalized, weekly roadmap. Goal and daily time default to the profile when present. Creating a new plan replaces the current plan only after successful validation.
- /edge-roadmap action:view: view the current plan and its ID.
- /edge-roadmap action:complete plan:<shown ID> week:1: idempotently mark the milestone complete.
- /edge-practice action:start topic:Arrays difficulty:auto: generate an original exercise. The latest score on that topic takes precedence over the starting profile level. Scores >=80 increase difficulty, scores <50 decrease it, other scores keep the prior level. Explicit difficulty overrides this behavior.
- /edge-practice action:view and /edge-practice action:hint hint:1: view the current exercise and its pre-generated hints without another AI request.
- /edge-practice action:submit exercise:<shown ID> solution:<your non-confidential code or explanation>: static AI feedback and estimated score. Code is not executed; these scores are not verified test results. Only review metadata and score are retained in D1, not the submitted solution or feedback.
- /edge-progress: current roadmap milestones, current exercise and practice review summary.

Generation uses the configured provider (or explicitly enabled Groq fallback), shared daily quota and profile context (experience, languages, interests). No conversation history is read or written. Source code and profile context are transmitted to the selected AI provider for the requested task; do not submit secrets or employer/client code. Generated structures are validated before storage; malformed AI replies leave existing data unchanged. Current roadmap and current exercise are single slots per user; creating another replaces the previous one. Historical review metadata is retained; historical roadmaps/exercise prompts, executable judging and richer assessments are future work. AI practice scores are advisory only and adaptation is a heuristic.

The five-request-per-UTC-day staging quota includes generation, review, AI questions and provider connection tests. View, hints, completion and progress do not consume AI quota. Automated tests use mock providers and SQLite. Live model generation, D1 migrations and Discord responses still need verification.

### Configurable staging AI budget

The default is five live provider attempts per UTC day. To raise or lower the application limit, set AI_DAILY_LIMIT as a Worker secret (integer 1–50, invalid values fall back to five). Example: `npx wrangler@4 secret put AI_DAILY_LIMIT` and enter 20. Existing usage is retained, so five used requests leave 15 remaining at a limit of 20. /edge-status displays usage and reset time. The cap is shared by AI questions, connection tests and generation/review. It counts reserved attempts even when the provider fails, to avoid repeated calls. Provider-side quotas/billing are independent; raising this limit does not increase a provider's free allocation, and may increase billed usage on paid accounts. No schema changes required.

## Phase 4 — Daily reminders, flashcards and revision analytics

Deploy into the same migration Worker and D1 database:

```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
node register-commands.mjs
```

The existing test DM command /edge-reminder is unchanged. The daily scheduler uses the same existing minute Cron Trigger; it does not consume AI quota or require Redis.

- /edge-daily action:set hour:19 minute:0 timezone:Asia/Kolkata mode:both opts in to one combined daily learning/revision DM. If omitted, defaults to the prior settings or profile timezone, 19:00, both.
- /edge-daily action:status shows schedule and latest claimed/sent/failed delivery; action:disable stops future daily notifications (an already in-flight send may finish).
- /edge-flashcards action:generate topic:Java count:3 generates 1–5 original cards per AI request.
- /edge-flashcards action:create topic:Java question:What is JVM? answer:Java Virtual Machine creates a card without AI.
- /edge-flashcards action:list shows the latest five cards; optional topic filters them. action:remove card:<id> archives a card, preserving review analytics.
- /edge-revision action:due displays the oldest due question and its card ID/version, without revealing the answer.
- /edge-revision action:reveal card:<id> reveals answer and latest version.
- /edge-revision action:rate card:<id> version:<shown version> rating:good rates self-reported recall. Valid ratings again/hard/good/easy. Again revisits after 10 min; hard after 1 day and steps backward; good advances one stage; easy advances two. Advancing stages uses bounded intervals 1, 3, 7, 14 and 30 days. A SQLite trigger atomically records each review with the rescheduled card; stale versions and repeated review IDs do not create extra reviews.
- /edge-revision action:stats displays active/due/next-day cards, advanced stages, total/last-seven-day reviews, rating distribution and up to five topic-level due counts.

Daily reminder delivery is best effort: one claim per user/local calendar day, within the first 60 minutes after the configured time on that local day. Revision-only mode sends nothing if no card is due; both mode sends learning guidance plus a due-card count if applicable. Missed windows (including DST skipped hours), disabled DMs and ambiguous/failed sends may result in no notification; they are not retried that day. A daylight-saving repeated hour does not create a second claim for the same local date. Only the single configured tester receives these DMs. Enabling a schedule near the current local time is a useful live test. Monitor actual Worker CPU/time and D1 usage; the minute trigger checks one user's preferences even when inactive.

Manual card creation and review do not consume AI quota. Only AI generation consumes one shared request; card data is stored as plaintext in D1, and the topic is sent to the chosen provider. No confidential content. Staging storage is capped at 200 total card records including archived cards; archive preserves statistics, not storage reclamation. Self-reported recall/stage is not a verified knowledge or mastery measurement. The interval algorithm is a simple heuristic, not FSRS. Automated tests run real SQLite and mocked Discord/Groq; live Cron/DM and D1 trigger behavior must be validated on Cloudflare.

## Native Discord UI refresh

Pull, deploy and register commands as usual (no migrations or new secrets):
```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 deploy
node register-commands.mjs
```

Open /edge-home for the private TARS workspace: daily focus, due cards, remaining AI allowance, roadmap progress, and navigation buttons. Existing slash commands now return consistent colored native embeds with relevant buttons. Profile editing, asking questions, generating roadmaps and exercises, submitting solutions, creating flashcards, configuring reminders, and AI configuration actions use Discord modals. Roadmap milestone buttons and flashcard reveal/rating controls call the same domain services as slash commands. Button navigation updates the original ephemeral message; form submission creates a private response. DM reminders have a native embed, not interactive buttons, because the allowlist intentionally requires a guild context. Some advanced actions (such as changing profile timezone or years, and archiving cards or removing skills) remain slash-command shortcuts.

No web app or custom Discord theme is required. Discord controls final rendering, theme, responsive layout, and button colors. The UI is designed within those native constraints, not a replica of another application. All signed interactions, including buttons and modals, are checked against the same test user, server, and application; unknown controls fail closed. Automated tests inspect native payloads and confirm button navigation, modal submission, duplicate review protection, denial for another user, and row/ID limits. Actual desktop/mobile rendering and modal behavior still require live Discord testing.

## Phase 5 — Coding sheets and Components V2

The private `/edge-home` dashboard now uses Discord Components V2 containers, distinct
learning/library/settings sections, visual progress indicators, contextual buttons and native
dropdowns. Existing command views are upgraded on deferred replies; navigation is still
restricted to the configured staging guild, application and tester.

`/edge-sheet action:explore` opens the 12-entry catalog. Follow a sheet, select an individual
problem, open it on its original platform, mark it solved, or continue to the next
unlogged problem. The home dashboard shows followed sheets and unique solves.

- Ready to track: TARS Foundations (9 links), Interview Handbook 75 (75 links, MIT
  attribution in `licenses/tech-interview-handbook-MIT.txt`), and AtCoder Educational DP (26 links).
- Other catalog entries are links to publisher sources, including Striver A2Z, Striver SDE,
  NeetCode, Blind 75, LeetCode study plans, CSES, Grind 75 and Codeforces. Follow and import
  direct problem URLs; complete third-party collections and problem descriptions are not copied.
- Custom sheets and imports accept direct HTTPS LeetCode, Codeforces, CSES and AtCoder
  problem links, up to 50 per import, 500 per sheet and 20 sheets per staging user.
  Optional topic/difficulty are user-assigned; unclassified metadata is not inferred.
- One canonical solve per user/problem across every sheet. These logs are self-reported
  (not verified by any platform). Platform account sync, points, badges and leaderboards
  are future phases. Import does not fetch submitted URLs.

From `apps/edge` on the migration branch:

```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
node register-commands.mjs
```

The new migration is `0006_sheets.sql`. Apply it before deployment because the home
dashboard reads sheet stats; missing database schema errors report the migration step
rather than a generic error. Check `/edge-home`, Explore sheets, Follow sheet, select a
problem, mark solved, and verify the sheet progress and home counters. Components V2
message layouts need a live Discord smoke test; local tests use signed requests and
mock Discord HTTP with real in-memory SQLite.

## Phase 6 — Platform accounts, verified rewards and progression

Apply `0007_progression.sql` before deploying. It preserves Phase 5 solve history.
Three new commands (and Home buttons) are available:

- `/edge-rank` — level, XP, verified XP, active/best streak, weekly activity, platform
  breakdown and eight automatic milestone badges. `view:badges` opens the collection.
- `/edge-solve url:<direct problem link>` — self-report an accepted solution from
  LeetCode, Codeforces, CSES or AtCoder without first adding it to a sheet.
- `/edge-platform action:list` — connect, inspect, verify, sync or disconnect an account.
  `action:link platform:codeforces handle:<username>` starts a 30-minute ownership
  challenge. Temporarily copy the displayed random code into the public Codeforces
  Organization field (or first name), save it, then press Verify ownership. Restore
  the field afterward. Verification expires after 30 days; renew with Connect / renew.
  No platform password, session cookie or API key is collected.
- After verification, `action:sync platform:codeforces` imports accepted individual
  final-tested public submissions via official `user.status`. Each request scans up to
  100 recent submissions; `page:2` through `page:100` can scan older history manually.
  A durable two-minute manual cooldown and global API gate prevent rapid requests.
  The existing cron checks the verified staging account for automatic recent sync once
  per 24 hours (including unsuccessful attempts). It never syncs an unverified or
  disconnected account. Imported solves immediately count in any matching sheets.
- By default, LeetCode username linking saves a profile reference only. With an
  authorized service configured, the optional LeetCode adapter described below
  adds personal sync. CSES and AtCoder remain self-reported.

Personal XP: 5 per distinct personal-only solve, including synced LeetCode and existing Phase 5 solves.
A verified Codeforces solve replaces that 5 XP with 10 XP (rating below 1300 or no
rating), 25 XP (1300–1899), or 50 XP (1900+). Verified XP is also reported separately;
self-reports will not count toward future verified competitive rankings. One canonical
problem per user receives one reward, even across sheets or repeat syncs. For unrated
tasks, 10 XP is the conservative default. Team submissions, Gym tasks, non-final
testsets, rejected and invalid submissions are skipped. Each 100 personal XP advances
one level. Badges are computed from lifetime milestones. Personal streaks count unique
logged UTC calendar days, not multiple submits on the same day. New imported records
use official submission dates; upgraded manual records retain original log dates.
Weekly totals begin Monday UTC.

Disconnect disables sync but preserves existing solves and rewards; a previously
verified Codeforces handle stays reserved to the same account and cannot be changed
in this staging version. No community leaderboard is exposed in this phase.

Deploy from the migration branch:
```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
node register-commands.mjs
```

Smoke-test Home > My rank, Achievements, Accounts, Log a problem, Codeforces
ownership proof, Sync recent, and sheet progress. External Codeforces connectivity
and Discord rendering require a live staging test; local tests use simulated API
responses and real SQLite. A Worker-side 403/429 or unavailable API is reported safely,
without awarding verified XP. See https://codeforces.com/apiHelp/methods for API methods
and https://codeforces.com/apiHelp/ for the public request limit.

### Authorized sheet file URL imports

Open `/edge-sheet action:explore` > **Import file URL** to create a new sheet.
On an existing sheet use **Import file URL** to append to it. Paste a public
GitHub blob or raw file URL and confirm that you own the file or have permission
to import it. Slash equivalent: `/edge-sheet action:import-url source:<URL> title:<name> permission:True`;
for an existing sheet provide its `id` instead of a title.

Supported files: CSV with a `url` (or `link`) column and optional `topic` and
`difficulty`; JSON array of URLs or objects with those fields (also
`{"problems":[...]}`); plain text and Markdown containing direct problem URLs.
A small independent example is in `examples/sheet-manifest.csv`. Only canonical
LeetCode, Codeforces, CSES and AtCoder links, derived titles and optional metadata
are stored. Unsupported links are skipped, duplicates collapse, and imported
difficulty remains self-reported. The import limit is 500 unique problems per
file/sheet and 256 KiB per file. New sheets and problems are written in a D1 batch.

The fetcher only requests public files from raw.githubusercontent.com over HTTPS:
no redirects, cookies, credentials, arbitrary hosts, HTML scraping or recursive
link crawling. Private repositories, dynamically rendered pages, Google Docs,
and publisher sheets are not supported in this release. Permission is a user
confirmation, not an automated license check. Do not import unauthorized copies of
third-party collections. TakeUforward restricts automated scraping without consent;
the Striver catalog link remains an external source and its content is not
automatically copied. A public file URL alone does not establish permission.

No database migration is needed for this feature. Deploy the Worker and re-register
commands. Test imports using an authorized file from a public GitHub repository.

#### Compatibility update
The public GitHub importer now tries the official repository contents API with
the raw-media Accept header when the raw download fails. The fallback supports
normal single-segment refs such as main (or a commit SHA). Both endpoints are
fixed GitHub HTTPS hosts, unauthenticated and redirect-free. Download errors
identify upstream HTTP status or a network/timeout failure rather than displaying
an upstream response body; parse errors identify unsupported formats or malformed
CSV/JSON. No database migration is needed.

Direct GeeksforGeeks problem paths and TakeUforward /practice/dsa/ problem paths
are now supported as link-only records from user-authorized manifests and manual
logging. They are not scraped, and completion remains self-reported (5 personal
XP, not verified XP). Tracking URLs are deduplicated by canonical problem key.

#### Worker compatibility fix
The existing `2025-12-01` compatibility date does not enable fetch's
`redirect: "error"` mode. Both GitHub and Codeforces requests now use
`redirect: "manual"` and explicitly reject all redirect statuses without
following the Location header. This preserves the fixed-host policy without
changing the Worker compatibility date or requiring a new flag. No migration
or slash-command registration is needed for this fix; redeploy the Worker.

## Phase 7 — Community arena and daily/weekly competitions

New migration `0008_community.sql` preserves existing profiles and solves. It
adds opt-in community membership, challenge participation and immutable result
snapshots plus the first-verification timestamp for future Codeforces solves.

- `/edge-community action:dashboard` (or Home > Community): join with a
  chosen alias. Server visibility is opt-in, and global visibility is separately
  optional. No AI settings, private messages, keys or profile details are shared.
- Daily sprint: 1 verified solve goal, midnight-to-midnight UTC. Weekly marathon:
  5 verified solve goal, Monday-to-Monday UTC. Join a challenge before solving.
  Challenges are created lazily and use the configured server's identity.
- Entrants need a currently verified Codeforces account. Scores count each
  canonical accepted problem once, using its official submission timestamp
  after joining and before the end; only first-time verified imports before the
  24-hour sync grace deadline qualify. Previously verified solves and manual
  solves do not count for competitions. Current standings are provisional.
- Ranking: verified XP descending, then distinct solves descending; equal scores
  and solve counts share a place. First place earns a separate competition trophy
  only if at least two participants score positive points; solo completion does
  not mint a trophy. Trophies do not inflate personal or verified XP. Daily and
  weekly competitions can overlap. Cron settles at most four due contests per
  tick atomically and history displays the saved results.
- `action:leaderboard scope:server` and `scope:global` rank lifetime verified XP,
  showing up to 20 consenting members. Global currently spans only this staging
  database, which is restricted to one configured guild. No public announcements
  are posted automatically; all Discord views remain private.
- `action:history` opens recent settled challenges and personal results; final
  standings use anonymized aliases ("Former member") when a participant opts out.
  Leaving hides the profile and withdraws unfinalized entries; a withdrawn entry
  cannot be rejoined within the same period. Final results and trophies persist.

### Invite additional staging testers (optional)

The original `TEST_USER_ID`, `TEST_GUILD_ID` and application ID restrictions
remain mandatory. To let friends test, set a new Worker environment variable
`TEST_ADDITIONAL_USER_IDS` to a comma-separated list of up to ten Discord user
IDs. The bot is **not** opened to every server member. Invited accounts can use
the bot's private commands, including per-user AI quotas, and can opt in to
the arena. Cron rotates Codeforces sync through the primary and explicitly
invited testers, at most one API call per tick, once per 24 hours per account.
Reminder commands for additional testers report that delivery is limited to the original tester. If additional testers need
full daily/one-off reminder delivery, that is a later multi-user production task.

Deploy:
```powershell
git pull --ff-only origin feature/cloudflare-migration
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
node register-commands.mjs
```
Use Home > Community, choose a unique alias, join a daily/weekly challenge after
verifying Codeforces, solve and sync, then open Standings, leaderboards and
History. Test with at least two explicitly invited verified accounts for trophies.
The local tests exercise simulated multi-user/guild scenarios and real SQLite;
the live Discord and Cloudflare integration still needs a staging smoke test.

### Optional LeetCode sync adapter

Phase 7+ adds an adapter compatible with the response format of
[alfa-leetcode-api](https://github.com/alfaarghya/alfa-leetcode-api), not a
dependency on its hosted demo. Its MIT license covers the wrapper code, not
access to LeetCode data. LeetCode's [Terms of Service](https://leetcode.com/terms/)
restrict scraping and unattended access. No direct GraphQL requests or public
demo endpoint are configured by TARS.

- Apply `0009_leetcode_sync.sql` before deploying. With no
  `LEETCODE_APPROVED_API_BASE_URL`, LeetCode continues to support manual logging only.
- Only configure that Worker environment variable when the operator has an
  authorized HTTPS service and permission for the intended automated access.
  The service must expose GET `/:username` returning `{username,about}` and
  GET `/:username/acSubmission?limit=20` returning
  `{count,submission:[{titleSlug,timestamp,statusDisplay}]}`.
  The timestamp is Unix seconds and status must be Accepted. Do not supply user
  credentials or browser session cookies. The Worker rejects redirects, oversized
  responses and provider errors.
- In Discord, open Accounts > LeetCode > Connect / renew, enter the username,
  temporarily put the displayed proof in public About Me, then Verify; restore
  the original field afterward. The proof expires in 30 minutes; renew ownership
  every 30 days. Cached profiles may need five minutes to update.
- Sync recent fetches up to 20 accepted submissions; it is not a full historical
  import. The Worker uses canonical problem keys to update every followed sheet,
  preserving prior solve dates and granting the same 5 personal XP as manual logs
  for new problems. It never awards verified XP or competition points from this
  provider; Codeforces remains the verified competition source.
- Manual sync has a five-minute account cooldown; scheduled sync attempts once
  per day for explicitly permitted testers. A durable 35-second provider gate
  limits aggregate requests. Disconnect stops future sync without deleting history.
- Tests use mocked provider responses; the deployment does not assume permission
  to access the public wrapper or that a live provider is reachable.
