# Run the player check-in browser tests

Start the staff and player apps on loopback addresses. Point both apps and the
seeder at the same disposable, migrated PostgreSQL database.

```bash
export E2E_STAFF_URL=http://127.0.0.1:3000
export E2E_PLAYER_URL=http://127.0.0.1:3003

cd apps/player
pnpm test:e2e:seed
pnpm test:e2e
pnpm test:e2e:report
```

Playwright requires both URLs to be explicit HTTP(S) origins on `localhost`,
`127.0.0.1`, or `[::1]`. Set `DATABASE_URL` to the disposable database before
running the seeder. The seeder writes `e2e/seed-context.json`. Both
`pnpm test:e2e` and `pnpm test:e2e:run` use the existing seed context.

## What gets tested

1. **Staff app reachability** — verifies the sign-in page loads
2. **Player page loads** — each player's token URL renders correctly
3. **Pre-session form** — fills wellness values and submits
4. **Post-session form** — fills RPE/duration and submits
5. **Data integrity** — validates the seed context

## What gets created

Each test run seeds these entities with a unique timestamp:

| Entity | Count | Naming |
|---|---|---|
| Club | 1 | `E2E Test Club <timestamp>` |
| Team | 1 | `E2E Test Team <timestamp>` |
| Season | 1 | Current window (July–June) |
| Staff user | 1 | `e2e-test-<timestamp>@loadzone.app` |
| Players | 3 | `E2E Player 01` – `E2E Player 03` |
| Sessions | ~8 | Past week + upcoming |

## Cleanup

Data is NOT automatically cleaned up after tests (to allow debugging).

To clean up manually:

```bash
pnpm tsx apps/player/e2e/helpers/seed-test-data.ts --cleanup apps/player/e2e/seed-context.json
```

## Configuration

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | Required for seeding | Disposable PostgreSQL connection string |
| `E2E_PLAYER_URL` | Required | Loopback player app origin |
| `E2E_STAFF_URL` | Required | Loopback staff app origin |
| `E2E_PLAYER_COUNT` | `3` | Number of test players |

## Project structure

```
apps/player/e2e/
├── playwright.config.ts          # Playwright configuration
├── helpers/
│   └── seed-test-data.ts         # Standalone DB seeder (run with tsx)
├── tests/
│   └── player-checkin.spec.ts    # E2E test suite
├── package.json                  # ESM config for Playwright
└── README.md                     # This file
```
