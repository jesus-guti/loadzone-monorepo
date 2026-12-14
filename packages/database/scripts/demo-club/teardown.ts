/**
 * Deletes ONLY the "Loadzone Demo" club, everything under it and its demo user.
 *
 *   DATABASE_URL=... pnpm --filter @repo/database demo-club:teardown -- --dry-run
 *   DATABASE_URL=... pnpm --filter @repo/database demo-club:teardown -- --confirm-production
 */
import {
  databaseHost,
  FlagError,
  parseFlags,
  redactSecrets,
  requireDatabaseUrl,
} from "./cli";
import { DEMO_USER_EMAIL } from "./constants";
import { openDatabase } from "./database";
import { blobToken, removeDemoMedia } from "./media-store";
import { formatTeardown } from "./report";
import { runTeardown, TeardownRefusedError } from "./teardown-core";
import { prismaTeardownStore } from "./teardown-store";

const FLAGS = {
  "dry-run": "boolean",
  "confirm-production": "boolean",
  email: "string",
} as const;

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2), FLAGS);
  const url = requireDatabaseUrl(process.env);
  const dryRun = flags["dry-run"] === true;
  console.log(`Database host: ${databaseHost(url)}`);
  if (!(dryRun || flags["confirm-production"] === true)) {
    throw new FlagError(
      "Writing needs --confirm-production. Use --dry-run to preview."
    );
  }

  const db = openDatabase(url);
  try {
    const email =
      typeof flags.email === "string" ? flags.email : DEMO_USER_EMAIL;
    console.log(
      await removeDemoMedia(db, { token: blobToken(process.env), dryRun })
    );
    const report = await runTeardown(prismaTeardownStore(db), {
      email: email.trim().toLowerCase(),
      dryRun,
    });
    for (const line of formatTeardown(report)) {
      console.log(line);
    }
    if (dryRun) {
      console.log("Dry run: nothing was written.");
    }
  } catch (error) {
    if (error instanceof TeardownRefusedError) {
      console.error(error.message);
    } else {
      console.error(
        redactSecrets(
          error instanceof Error ? error.message : String(error),
          url
        )
      );
    }
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof FlagError ? error.message : "Failed.");
  process.exitCode = 1;
});
