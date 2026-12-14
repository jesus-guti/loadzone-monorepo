# Loadzone Demo club

Seeds and removes one isolated demo club, "Loadzone Demo". It needs no schema
change. The marker is the club slug `loadzone-demo` together with the name
"Loadzone Demo". Teardown refuses any club that matches only one of the two.

## What the seed creates

- One club, one team ("Primer Equipo"), the current season and 20 invented
  players, with a crest and player photos when the images are committed (see
  "Photos and crest").
- About 7 weeks of history up to today: trainings named MD+1, MD-4, MD-3 and
  MD-2 plus a Sunday match each week with lineup, substitutions and minutes,
  attendance, wellness and RPE check-ins, and 3 injuries (one still open).
- One COORDINATOR user whose only membership is this club. The password is
  random, generated per run and never stored.

It reuses the system form templates `system-wellness-pre` and
`system-rpe-post`. If they are missing, the seed stops. It never creates them.

## Running

`DATABASE_URL` comes from the process environment only. The scripts do not
read `.env*` files. They print the database host and nothing else about the
connection.

```sh
export DATABASE_URL=...           # the target database
export BLOB_READ_WRITE_TOKEN=...  # optional: upload the crest and photos

# Preview. Reads the demo club, writes nothing.
pnpm --filter @repo/database demo-club:seed -- --dry-run

# Create. Needs the explicit flag.
pnpm --filter @repo/database demo-club:seed -- --confirm-production

# Rebuild: tear down, then seed again.
pnpm --filter @repo/database demo-club:seed -- --confirm-production --regenerate

# Remove the demo club, its data and the demo user.
pnpm --filter @repo/database demo-club:teardown -- --dry-run
pnpm --filter @repo/database demo-club:teardown -- --confirm-production
```

Seed flags: `--dry-run`, `--confirm-production`, `--regenerate`,
`--credentials-file <path>` (writes the password to a new file with mode 0600
instead of stdout; it refuses to overwrite), `--email <address>` (default
`demo@loadzone.app`). Teardown flags: `--dry-run`, `--confirm-production`,
`--email`.

If the demo club already exists, the seed prints a message and does nothing.
If a run stops part-way, rerun with `--regenerate` or run the teardown.

The seed prints the user email, the sign-in URL and one player link
(`https://player.loadzone.app/<token>`). The password is printed once, or
written to the credentials file.

## Photos and crest

Images live in `media/`: `crest.png` and `players/<shirt number>.jpg` (also
`.webp` or `.png`). The seed uploads each one to the private Vercel Blob store
under the app's own upload keys and stores the `/api/blob?pathname=` value, so
both the staff app and the player app show them. It needs
`BLOB_READ_WRITE_TOKEN` for the same store the apps use. Without the token, or
without the files, the club is seeded with no images.

Teardown (and `--regenerate`) deletes those files first, while the rows still
say which files they are. It deletes only private paths under the demo club or
its teams.

## Teardown scope

Teardown looks up the club by slug, checks the marker, then deletes with
explicit club-scoped statements, leaf tables first, then the club, then the
demo user. It never lists or reads other clubs. The user is deleted only if
every membership they have is in the demo club, they are not a platform
operator, and no player is linked to them.

## Files

- `generate.ts`: pure, deterministic data generator (seeded RNG, injected clock).
- `teardown-core.ts`: marker check, order and user rules behind `TeardownStore`.
- `teardown-store.ts`: the Prisma implementation of that store.
- `seed-writes.ts`: Prisma writes for a generated plan.
- `seed.ts`, `teardown.ts`: the CLIs.
