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

Each write is scoped by the signed Discord user ID. Newer profile writes win over older deliveries; clients should submit changes sequentially. The current allowlist is deliberately limited to one user, one guild and one dedicated test app. There is no production data import, no user-specific API key storage, and no public registration.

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

The script validates the token's application ID and upserts the eight guild commands individually. It does not globally register or bulk-delete other commands.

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
