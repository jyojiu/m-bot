# TARS: Soft Host + Aiven deployment

This configuration targets one persistent Node.js 24 process on a Linux/Pterodactyl-style bot host. Soft Host advertises 2 GB RAM and 10 GB storage for its Advanced Bot plan. Its exact startup and terminal capabilities must be confirmed with support before payment. Do not purchase a shared website plan. Use one running TARS instance per token.

## 1. Provision services

- Soft Host: Advanced Bot, monthly billing. Confirm Node.js 24, ability to upload/clone the full repo, one-time shell commands or a configurable startup command, pnpm 10 / Corepack, persistent filesystem and outbound TLS to Aiven's assigned nonstandard ports and Discord/AI endpoints. The Pterodactyl game console is **not** necessarily a shell. Ask support if terminal/setup commands are unavailable.
- Aiven: create **Free PostgreSQL** and **Free Valkey**, not a paid trial. Confirm the free plan for each in the dashboard; prefer nearby regions when offered. No MySQL service is needed. Download the PostgreSQL project's CA certificate. Check Valkey `maxmemory-policy=noeviction` (required for BullMQ reliability). Free services can be suspended when inactive and are not backed by a production SLA.
- Discord: use the existing TARS application, bot token, application ID and test guild ID. Commands remain guild-scoped. Existing encryption keys must be preserved if migrating user data.

## 2. Upload and configure

Upload/clone the entire `main` branch into the server's persistent working directory (typically `/home/container`). Do not upload local Windows `node_modules` or your local development database. Build dependencies must be installed on Linux. Use secure file transfer or the private panel, never a public repository or public logs, for secrets. The CA file is public trust material; download it directly from Aiven.

Create `certs/postgres-ca.pem` in the server directory using that CA file. Create a root `.env` from `.env.example` and replace values privately:

```dotenv
NODE_ENV=production
DISCORD_TOKEN=<existing bot token>
DISCORD_CLIENT_ID=<application ID>
DISCORD_GUILD_ID=<guild ID>
DATABASE_URL=postgresql://USER:ENCODED_PASSWORD@HOST:PORT/defaultdb?sslmode=require
DATABASE_CA_FILE=/home/container/certs/postgres-ca.pem
REDIS_URL=valkeys://default:ENCODED_PASSWORD@HOST:PORT
AI_ENCRYPTION_CURRENT_VERSION=1
AI_ENCRYPTION_KEY_V1=<existing 32-byte base64 key>
```

Use the actual absolute CA path if your host's directory differs. Use the service URIs provided by Aiven; do not remove URL encoding or enable plaintext Valkey. `rediss://` also works. For this deployment the runtime adds `sslmode=verify-full` and `sslrootcert`; Prisma Migrate receives the CA as `sslcert` with strict TLS acceptance. Do not set `NODE_TLS_REJECT_UNAUTHORIZED=0` or use a no-verify URL. Keep existing versioned AI keys. For a genuinely empty database only, generate a new key privately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` and store it securely. Never share keys in chat or logs.

## 3. Existing data versus clean install

A new cloud database does not include local users, encrypted AI configurations, progress, solved questions or notes. Decide whether to transfer them before release. For migrating existing data, back up the local database and all encryption keys, restore the complete PostgreSQL dump (including `_prisma_migrations`) to an empty cloud database, then deploy only pending migrations. Use `pg_dump`/`pg_restore` with an authenticated TLS connection and a compatible PostgreSQL client; keep the dump encrypted/off-host. Do not overwrite a nonempty destination and never run `prisma migrate reset` in production. Pause the local bot before switching the hosted bot on to prevent duplicate notifications.

## 4. One-time release and subsequent updates

From the repository root in a real Linux shell (not a bot console), ensure Node.js 24 and pnpm 10.0.0 are available. If Corepack is installed but pnpm is not, run `corepack pnpm --version` and ask the provider to enable the pnpm shim (`corepack enable pnpm`, if permitted). Install the locked dependencies, including dev dependencies needed for compilation and migrations:

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile --prod=false
pnpm production:check
pnpm production:prepare
```

The prepare command builds all packages, deploys pending migrations, idempotently seeds the skill catalog, and registers the Discord guild commands; a failure stops the release. Verify the output before startup. The coding-sheet catalog is initialized by the existing bot logic as needed. If the host only offers an entry file field, ask support how to run the above one-time setup or use a separate build/release workflow; do not guess at a panel command that could run on every restart.

Set the startup command to `node scripts/production.mjs` (or `scripts/production.mjs` as the entry file if the host starts Node itself). It loads the root .env, validates the settings, and starts the compiled bot. It does not rerun migrations on restart. Do not enable automatic npm install over this pnpm workspace. Before updates, stop the running process, take a database backup, update the source, repeat the install/check/prepare steps, then start the process.

## 5. Smoke test

- Confirm PostgreSQL connected and TARS online in the console; no TLS warnings or recurring reminder worker connection errors.
- `/ping`, `/profile`, `/sheet explore`, `/ai configurations`; test an AI request with your own key.
- Enable a test reminder for the current hour and confirm it is received once, then disable it if not wanted.
- Monitor RAM, disk and logs; confirm restart behavior and test data survives a restart. Build memory can exceed runtime memory, so ask the host before changing memory limits. Keep off-host backups and your encryption keys; never commit `.env`, CA uploads or database backups.

GitHub Actions continues to verify pushes using a disposable PostgreSQL database; it does not contain production credentials or automatically deploy to Soft Host. Live TLS, deployment and provider billing must be verified once accounts are provisioned.
