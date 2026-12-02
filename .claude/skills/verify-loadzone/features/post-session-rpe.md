# Post-session RPE to Carga

## Sub-features

- Player sends an RPE from 0 to 10.
- Staff sees it in the player's row on Carga and in the CSV export.

## How to get to it (user POV)

Player: personal link, tab "Post-sesión". Staff: sign in, "Carga" in the sidebar.

## Driving it with Playwright

`scripts/drive-checkin.mts`: sends RPE 7 as "QA Guided 12", checks the stored row, then checks today's cell in the exported CSV.

## Gotchas

- The script refuses to run if the QA player already has an entry for today.
- The first staff sign-in after opening the form is sometimes rejected with a CSRF redirect (`/api/auth/signin?csrf=true`). The script retries and prints it. The cause is not known.
- With no session minutes that day, "Tiempo" and "Carga del día" are 0. This journey does not prove load or team mean calculations. For those, a day with session minutes and several RPE values (including 0) is needed.
