---
name: verify-loadzone
description: Drive the running LoadZone apps (staff and player, web) the way a user does, against the staging database, and capture evidence. Use to prove a change to check-in, RPE, Carga or staff sign-in works.
---

# Verify LoadZone

Run every command from the repository root.

## Safety

- Staging is the Neon host `ep-small-fog-*`. Production is `ep-icy-rice-*`. The scripts refuse any other host than staging.
- Do not run `seed-age-band-qa` or `seed-wellness-demo` without first checking that `packages/database/.env.local` points to staging: they load it with priority over your environment.
- Only touch the `qa-age-band-staging` club. Staging also holds other teams.
- Never print or log a player token or a database URL.
- Do not test uploads: storage variables are not isolated by these scripts.
- If `packages/database/prisma/migrations` changed versus the base branch, stop before Launch. Name the new migration folders. Do not run `prisma migrate` against staging or production. Continue only after the maintainer says staging was migrated.

## Launch

Run each in its own background task:

```bash
./.claude/skills/verify-loadzone/scripts/launch.sh app
```

```bash
./.claude/skills/verify-loadzone/scripts/launch.sh player
```

Staff is on port 3100, player on 3103. Ready means the doctor passes and `/sign-in` on 3100 returns 200. The first visit to each route compiles, so it is slow.

Next.js allows one dev server per app folder. If the maintainer already runs one, stop and ask; do not kill it.

## Doctor

```bash
./.claude/skills/verify-loadzone/scripts/doctor.sh
```

## Drive

```bash
pnpm dlx tsx .claude/skills/verify-loadzone/scripts/drive-checkin.mts
```

It uses Playwright. For a feature without a script, copy this one and use roles and labels as selectors. QA staff credentials are the constants in `packages/database/scripts/seed-age-band-qa.ts`.

If the QA club is missing, report it; do not seed without asking.

## Evidence

Saved in `.scratch/verify-evidence/<timestamp>/` (ignored by Git): screenshots, the Carga CSV and `result.json`. A proof needs the user action, the stored row and what staff sees. Report any sign-in retry.

## Cleanup

Stop the two background tasks you started, by task, never by process name. The drive script deletes the entry it created. Streak or stats side effects on the QA player are not reverted. Keep the evidence.

## Features

See [features/README.md](features/README.md).
