# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.
@AGENTS.md
# Working rules for Claude
- Read PROJECT_GUIDE.md at the start of every session; it explains the project for Kunj. Update it after every feature (rules tables, file map, DB tables, API contracts).
- Pace: Fast. One feature at a time, explain it, ask one understanding question before moving on.
- Kunj does all Git himself; suggest commit messages only.
- Secrets only in .env.local, never in chat or commits.

# Commands
```bash
npm run dev                  # http://localhost:3000
npm run build                # next build (must work without DATABASE_URL; lib/db.ts connects lazily)
npm run lint                 # eslint
npm test                     # vitest run (all tests in tests/)
npx vitest run tests/rotation.test.ts       # one file
npx vitest run -t "goes Trupti"             # one test by name
npm run db:setup             # apply db/schema.sql (idempotent) + seed members/first turn
npm run db:reset -- --yes    # wipe and reseed the shared Neon DB (also the production DB!)
npm run invite -- Kunj you@example.com      # print a one-time invite link
```
Trigger a reminder job locally (dev only; `today=` fakes the date):
`curl -H "Authorization: Bearer <CRON_SECRET>" "http://localhost:3000/api/cron/morning?today=2026-12-07"`

# Architecture
**Kaam Chori**: Next.js 16 App Router PWA for a 4-person weekly cleaning rotation, deployed on Vercel, Neon Postgres, Web Push reminders. No ORM, no auth library. `proxy.ts` (Next 16's renamed middleware) only redirects logged-out visitors of in-app pages to `/login` by checking the cookie signature; real auth checks stay in each API route.

- **Pages** (`app/*/page.tsx`) are client-side: they call API routes through `lib/client.ts` `api()`, which never throws (returns `{ok, data}` or a readable `error`). API routes return `Response.json({ error: "plain English message" }, { status })`.
- **Database**: raw SQL via `sql` tagged template in `lib/db.ts` (Neon HTTP). Multi-statement writes use `transaction([sql..., sql...])`; race-prone "check then write" steps take `pg_advisory_xact_lock` with keys from `LOCK`. Schema lives only in `db/schema.sql` and must stay safe to re-run (`IF NOT EXISTS`, additive `ALTER`s). The DB enforces that `turns.week_start` is a Friday.
- **Rotation logic** is pure and tested: `lib/rotation.ts` (`getPhase`, `planNext`, `previewSchedule`), `lib/dates.ts` (everything in America/Toronto, dates as `YYYY-MM-DD` strings), `lib/personal.ts` (which personal reminder each person gets). Keep rules here as plain functions and add tests in `tests/`; DB side-effects live in `lib/turns.ts` (`createNextTurn`, `closeOverdueTurns`) and `lib/swaps.ts` (`applySwap`).
- **Turns model**: one row per week. `member_id` = who cleans, `slot_member_id` = whose rotation slot it is (differs after swaps). Misses add `penalty_weeks_owed` (+2, stacking); swaps create `paybacks` rows consumed when the next turn is created. Overdue weeks are closed lazily by `/api/turns/current` and by the cron jobs.
- **Auth**: HMAC-signed cookie `memberId:sessionVersion` (`lib/session.ts`); bumping `members.session_version` logs someone out everywhere. Admin is only `members.is_admin`, checked server-side with `requireAdmin()` (`lib/admin.ts`) on every admin route. Passwords: scrypt (`lib/password.ts`), lockout in `lib/lockout.ts`, one-time invite/reset links store only a SHA-256 hash (`lib/tokens.ts`). Route `[id]` params go through `parseId()` (`lib/ids.ts`).
- **Notifications**: `lib/push.ts` writes every message to the `activity` feed, then sends Web Push (`public/sw.js` displays it). Cron: `vercel.json` hits `/api/cron/morning` (14:00 UTC) and `/api/cron/evening` (23:00 UTC), guarded by `lib/cron-auth.ts`; `lib/reminders.ts` decides what to send by weekday.
- **Anonymous board** (`notes`, `note_replies`): there is intentionally no author column; never add one or log the writer anywhere (activity rows for board posts also never set `except_member_id`).
- `next.config.ts` enables `cacheComponents` and `partialPrefetching`; check `node_modules/next/dist/docs/` before relying on caching/route behavior.

# Conventions
- User-facing text is plain, friendly English; Gujarati (in Gujarati script) only as small touches (greetings, login tagline, some roasts in `lib/roasts.ts`).
- Every user action should be reversible (see the "Every change can be reversed" table in PROJECT_GUIDE.md); new actions need an undo path or a confirm step.
- `TEST_REPORT.md` records past bug hunts (BUG-n ids); `Claude outputs/` holds published artifacts, not app code.

# Spec-Driven Workflow Rules
- Never write application code for a multi-file feature or bug fix until a spec exists in `docs/specs/` and is approved.
- When implementing from a spec, execute ONE unchecked `- [ ]` task at a time.
- Run tests/typecheck after each task; only mark `- [x]` in the spec once verification passes.
- If implementation reveals a flaw in the spec, stop and update the spec file before continuing.