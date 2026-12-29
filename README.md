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

Requirements: Node.js 22.12+ (Node.js 24 recommended), pnpm 10+, Docker.

```bash
pnpm install --frozen-lockfile
cp .env.example .env
# Fill in the Discord credentials, database URL and AI encryption key in .env.
docker compose up -d postgres
pnpm --filter @m-bot/database exec prisma migrate deploy --config prisma7.config.ts
pnpm build
pnpm --filter @m-bot/bot deploy:commands
pnpm dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` for initial setup.
Keep all real credentials outside the repository. When pulling new migrations, back up your database and run the migration and build steps again before redeploying commands.

## Learning commands

- `/ask` — AI mentor; profile context and memory are optional.
- `/ai models configuration:<name>` — Fetch model identifiers from an owned provider configuration.
- `/ai usage` — Inspect recorded AI usage by date range.
- `/assessment start`, `next`, `status`, `cancel` — Adaptive MCQ or written assessments.
- `/assessment history`, `insights` — Recent sessions and evidence-based proficiency, strengths and gaps.
- `/practice start`, `list`, `view`, `hint`, `submit` — Save coding challenges and request static AI feedback. Submitted code is sent to the selected provider, not executed or stored by TARS.
- `/roadmap create` — Generate one measurable milestone per week for 1–8 weeks.
- `/roadmap view`, `list`, `complete` — Retrieve and complete saved milestones. Plan IDs are shown in the bot.

- `/progress` — Derived XP, level, streak and completion counts.
- `/notes add/list/view/delete` — Save and manage private study notes.
- `/revision add/due/list/reveal/grade/delete` — Create and self-grade flashcards on a fixed spaced repetition schedule.
- `/dev review/debug/explain/refactor/systemdesign/interview/interview_feedback/project` — Focused stateless AI tools. No code execution or persistent interview sessions.

Run the dependency-free scoring and roadmap validation tests with Node.js 24:

```bash
pnpm test
```

Run `pnpm verify` to generate Prisma, build, typecheck, run unit tests and validate Discord command payloads without Discord credentials. CI is configured to run migrations against an isolated PostgreSQL service.

Roadmap and assessment insights are private. A roadmap includes stored profile/assessment context only if context sharing is enabled.

## Project structure

- `apps/bot` — Discord application
- `apps/api` — HTTP API
- `apps/web` — companion web application
- `packages/database` — Prisma schema and database client
- `packages/shared` — shared types and utilities
- `packages/config` — shared tooling configuration
