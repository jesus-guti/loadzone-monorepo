# LoadZone bootstrap

Use this workflow for a new local database.

```bash
pnpm db:setup
```

This command generates the Prisma client, applies the schema with `prisma db push`, and seeds the base wellness and RPE forms, a Super Admin, a club, a team, an active season, and an optional demo player. Rerunning the seed can update the matching administrator’s credentials and the matching team’s category.

## Optional environment variables

Set these variables to customize the local seed:

```bash
BOOTSTRAP_ADMIN_EMAIL=admin@tuclub.com
BOOTSTRAP_ADMIN_PASSWORD='TuPasswordSegura123!'
BOOTSTRAP_ADMIN_NAME='Admin Club'
BOOTSTRAP_CLUB_NAME='Mi Club'
BOOTSTRAP_TEAM_NAME='Juvenil A'
BOOTSTRAP_TEAM_CATEGORY='Juvenil'
BOOTSTRAP_SAMPLE_PLAYER_NAME='Jugador Demo'
BOOTSTRAP_CREATE_SAMPLE_PLAYER=true
pnpm db:setup
```

## Defaults

The seed uses `admin@loadzone.local`, LoadZone Admin, Club Demo, Primer Equipo, Senior, and Jugador Demo. When `BOOTSTRAP_ADMIN_PASSWORD` is unset, it generates a password and prints it.

Sign in to the staff app with the seeded administrator. Use the printed demo player token to open the player app and try the daily check-in.
