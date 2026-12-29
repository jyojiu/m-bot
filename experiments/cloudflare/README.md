# TARS Edge — isolated Cloudflare Workers experiment

This is a **proof of concept**, not a migration of TARS. It runs independently of the existing Discord.js bot, PostgreSQL, Prisma, Redis and BullMQ. Do not change the production Discord application's Interactions Endpoint URL: enabling HTTP interactions changes how that application receives interactions.

The experiment uses signed Discord HTTP slash commands, Workers, D1 (SQLite), a one-minute Cron Trigger and an optional Groq API key. The only permitted command user and guild are explicitly configured. No production database credentials or data are required.

## What to test

| Command | Purpose |
| --- | --- |
| /edge-ping | Verify HTTPS interaction delivery and signature validation |
| /edge-status | D1 connectivity, last scheduler tick and optional AI configuration |
| /edge-ask | A short coding question via Groq (optional; five requests per UTC day) |
| /edge-reminder | Set a one-time test DM in 1–30 minutes, check status or cancel |

## 1. Get the isolated accounts ready

- A Cloudflare account on the **Workers Free** plan. Do not upgrade for this trial.
- Create a new Discord application/bot in the [Discord Developer Portal](https://discord.com/developers/applications), e.g. TARS Edge Test. Do **not** use the production application's token or endpoint.
- Install the test bot in a private test guild with the bot and applications.commands scopes. It does not need administrator permission or privileged Gateway intents. Enable DMs from the test server for the reminder.
- With Discord Developer Mode enabled, copy your user ID and test server ID. Copy the application ID and public key from the test app's General Information page and its bot token from the Bot page.
- Optional: a disposable Groq key and a model available to your account. Review Groq's own limits separately.

## 2. Prepare the Worker

From the repository root, with Node 24 or newer installed:

```sh
git switch experiment/cloudflare-workers
cd experiments/cloudflare
node --test tests/*.test.mjs
npx wrangler@4 login
npx wrangler@4 d1 create tars-edge-experiment
```

Copy the example configuration (PowerShell: `Copy-Item wrangler.jsonc.example wrangler.jsonc`; Bash: `cp wrangler.jsonc.example wrangler.jsonc`). Replace the database_id placeholder with the returned D1 database ID. If you already have a resource with that name, use a separate experiment-specific worker and database name.

```sh
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
npx wrangler@4 secret put DISCORD_PUBLIC_KEY
npx wrangler@4 secret put DISCORD_APPLICATION_ID
npx wrangler@4 secret put DISCORD_BOT_TOKEN
npx wrangler@4 secret put TEST_GUILD_ID
npx wrangler@4 secret put TEST_USER_ID
```

For the optional AI command:

```sh
npx wrangler@4 secret put GROQ_API_KEY
npx wrangler@4 secret put GROQ_MODEL
```

The secret commands prompt for values. Do not paste credentials into GitHub, chats, command arguments or public logs. Keep a record of the actual workers.dev URL from deployment. Both local configuration files are ignored by Git.

## 3. Connect the test Discord application

1. Visit the deployed Worker URL with /health appended: expect a small JSON status response (this does not check D1).
2. On the **new test application's** General Information page, save its Interactions Endpoint URL as the Worker URL with /interactions appended. Discord sends a signed PING to verify the endpoint.
3. Copy .dev.vars.example to .dev.vars and fill only the new application's ID and bot token and the test guild ID. Add `CONFIRM_DEDICATED_TEST_APP="YES"` after verifying all IDs belong to the experiment.
4. Run `node register-commands.mjs` from this directory. This verifies the token's application ID and only upserts four experimental commands in the test guild.
5. Run /edge-ping, then /edge-status. Try /edge-ask if configured, then /edge-reminder with Set and two minutes. Confirm the DM and check status. Try cancelling a pending reminder.

The initial cron configuration may take several minutes to propagate. Check the Cloudflare dashboard for invocation errors, CPU usage and D1 usage; a successful health check alone is not a successful Discord deployment.

## 4. Boundaries and cleanup

- Tests use Node's WebCrypto, mocked Discord/Groq HTTP calls and a real in-memory SQLite database behind a small D1-compatible adapter. These do not replace a deployed Workers runtime, Discord verification and live D1 test.
- The free-tier CPU, invocation and database quotas still apply. A cron tick every minute is about 1,440 invocations per day; inspect actual usage before expanding. This experiment is deliberately single-user.
- No Gateway events, message listeners, full onboarding, AI provider preferences, production database migration, BullMQ, community features or full slash-command portfolio are implemented here.
- D1 stores the test user's ID, interaction IDs, AI quota counts, reminder state and scheduler heartbeat. Submitted questions are forwarded to Groq but not stored in D1. Do not enter sensitive information.
- Reminder delivery is best effort, not a guaranteed exactly-once notification service. The database claims a reminder once; an ambiguous/failed DM is not automatically retried to avoid double sends. A crash after claiming may prevent delivery.
- To end the experiment, remove the test application's endpoint, delete the test Worker (including its Cron Trigger) and delete its isolated D1 database via the dashboard after exporting any test data you want to keep. Revoke the test secrets. Never delete production resources.

Official references: [Discord interactions](https://discord.com/developers/docs/interactions/receiving-and-responding), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
