# LoadZone

LoadZone helps amateur football staff plan sessions, monitor player wellness, and review training load.

## Workspace apps

| App | Purpose |
| --- | --- |
| `apps/app` | Staff workspace for wellness, sessions, load, and team management |
| `apps/player` | Player PWA for daily check-ins and session effort reports |
| `apps/api` | Scheduled jobs, webhooks, and integration endpoints |
| `apps/web` | Public marketing site |
| `apps/studio` | Prisma Studio for inspecting the configured database |

## Local setup

Use Node.js 22 and pnpm 10.24.0. Install dependencies with `pnpm install --frozen-lockfile`. See the [database bootstrap guide](LOADZONE_BOOTSTRAP.md) for a new local database.

Run `pnpm --filter app dev` for the staff app or `pnpm --filter player dev` for the player app. Run `pnpm check` before submitting changes.
