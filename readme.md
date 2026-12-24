# M-Bot — AI Developer Companion

A Discord-first AI companion for learning and practicing software engineering, with a companion web experience.

## Tech stack

- TypeScript + Node.js
- pnpm workspaces
- discord.js
- PostgreSQL + Prisma
- Redis + BullMQ (introduced when background jobs are needed)
- Next.js (companion web app)

## Getting started

Requirements: Node.js 22+, pnpm 10+, Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm dev
```

The first milestone focuses on the Discord bot and workspace foundation. API, database package, and web app will be added incrementally.

## Project structure

- `apps/bot` — Discord application
- `apps/api` — HTTP API
- `apps/web` — companion web application
- `packages/database` — Prisma schema and database client
- `packages/shared` — shared types and utilities
- `packages/config` — shared tooling configuration

## Migration commands 

pnpm --filter @m-bot/database exec prisma format
pnpm --filter @m-bot/database exec prisma validate
pnpm --filter @m-bot/database exec prisma migrate dev --name add_onboarding_progress
pnpm --filter @m-bot/database build

## deploy and test
pnpm --filter @m-bot/bot typecheck
pnpm --filter @m-bot/bot deploy:commands
pnpm dev
