/**
 * Seeds the isolated "Loadzone Demo" club. Idempotent: an existing demo club is
 * left alone unless --regenerate tears it down first.
 *
 *   DATABASE_URL=... pnpm --filter @repo/database demo-club:seed -- --dry-run
 *   DATABASE_URL=... pnpm --filter @repo/database demo-club:seed -- --confirm-production
 */
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { hash } from "bcryptjs";
import type { Prisma, PrismaClient } from "../../generated/client";
import {
  attachOperatorMembership,
  createClub,
  type StaffIdentityClient,
} from "../../staff-identity";
import { DEFAULT_NEW_TEAM_WELLNESS_LIMITS } from "../../wellness-limits";
import {
  databaseHost,
  FlagError,
  parseFlags,
  redactSecrets,
  requireDatabaseUrl,
} from "./cli";
import {
  DEMO_CLUB_NAME,
  DEMO_CLUB_SLUG,
  DEMO_USER_EMAIL,
  DEMO_USER_NAME,
  playerLink,
  SIGN_IN_URL,
  SYSTEM_RPE_CODE,
  SYSTEM_WELLNESS_CODE,
} from "./constants";
import { openDatabase } from "./database";
import { generateDemoClub, summarizeDemoClub } from "./generate";
import { blobToken, removeDemoMedia, uploadDemoMedia } from "./media-store";
import { formatSummary, formatTeardown } from "./report";
import { type TemplateRef, writeDemoData } from "./seed-writes";
import { isDemoClub, runTeardown, TeardownRefusedError } from "./teardown-core";
import { prismaTeardownStore } from "./teardown-store";

const FLAGS = {
  "dry-run": "boolean",
  "confirm-production": "boolean",
  regenerate: "boolean",
  "credentials-file": "string",
  email: "string",
} as const;

const BCRYPT_ROUNDS = 12;
const PASSWORD_BYTES = 18;

async function loadSystemTemplate(
  db: PrismaClient,
  code: string
): Promise<TemplateRef> {
  const row = await db.formTemplate.findUnique({
    where: { code },
    select: {
      id: true,
      clubId: true,
      isSystem: true,
      isActive: true,
      questions: { select: { id: true, key: true } },
    },
  });
  if (!(row?.isSystem && row.isActive) || row.clubId !== null) {
    throw new Error(
      `System form template "${code}" is missing. Run the bootstrap first; this script never creates it.`
    );
  }
  return {
    id: row.id,
    questionIds: Object.fromEntries(row.questions.map((q) => [q.key, q.id])),
  };
}

function printSummary(
  heading: string,
  plan: ReturnType<typeof generateDemoClub>
) {
  console.log(heading);
  for (const line of formatSummary(summarizeDemoClub(plan))) {
    console.log(line);
  }
}

async function createDemoAccess(
  db: PrismaClient,
  email: string,
  password: string
): Promise<string> {
  const identity = db as unknown as StaffIdentityClient;
  const actor = { kind: "platform" } as const;
  const club = await createClub(identity, {
    actor,
    name: DEMO_CLUB_NAME,
    slug: DEMO_CLUB_SLUG,
  });
  const user = await db.user.create({
    data: {
      email,
      name: DEMO_USER_NAME,
      passwordHash: await hash(password, BCRYPT_ROUNDS),
    },
    select: { id: true },
  });
  await attachOperatorMembership(identity, {
    actor,
    userId: user.id,
    clubId: club.id,
    role: "COORDINATOR",
  });
  return club.id;
}

function printResult(input: {
  email: string;
  password: string;
  credentialsFile: string | null;
  firstPlayerToken: string;
}): void {
  console.log("Demo club ready.");
  console.log(`  Email:       ${input.email}`);
  console.log(`  Sign-in:     ${SIGN_IN_URL}`);
  console.log(`  Player link: ${playerLink(input.firstPlayerToken)}`);
  if (input.credentialsFile) {
    try {
      writeFileSync(input.credentialsFile, `${input.password}\n`, {
        flag: "wx",
        mode: 0o600,
      });
      console.log(`  Password:    written to ${input.credentialsFile}`);
      return;
    } catch {
      console.error("Could not write the credentials file; printing instead.");
    }
  }
  console.log(`  Password:    ${input.password}`);
  console.log("  (shown once; it is not stored anywhere else)");
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2), FLAGS);
  const url = requireDatabaseUrl(process.env);
  const dryRun = flags["dry-run"] === true;
  const regenerate = flags.regenerate === true;
  const email = (
    typeof flags.email === "string" ? flags.email : DEMO_USER_EMAIL
  )
    .trim()
    .toLowerCase();
  const credentialsFile =
    typeof flags["credentials-file"] === "string"
      ? path.resolve(flags["credentials-file"])
      : null;

  console.log(`Database host: ${databaseHost(url)}`);
  if (!(dryRun || flags["confirm-production"] === true)) {
    throw new FlagError(
      "Writing needs --confirm-production. Use --dry-run to preview."
    );
  }
  if (credentialsFile && existsSync(credentialsFile)) {
    throw new FlagError(`Refusing to overwrite ${credentialsFile}.`);
  }

  const plan = generateDemoClub({ now: new Date() });
  const db = openDatabase(url);
  try {
    const existing = await db.club.findUnique({
      where: { slug: DEMO_CLUB_SLUG },
      select: { id: true, name: true, slug: true },
    });
    if (existing && !isDemoClub(existing)) {
      throw new TeardownRefusedError(
        `Refusing: the club with slug "${DEMO_CLUB_SLUG}" is not named "${DEMO_CLUB_NAME}". Nothing was touched.`
      );
    }
    const store = prismaTeardownStore(db);

    if (dryRun) {
      if (existing && !regenerate) {
        console.log("Demo club already exists: a real run would do nothing.");
        return;
      }
      if (existing) {
        console.log(
          await removeDemoMedia(db, {
            token: blobToken(process.env),
            dryRun: true,
          })
        );
        for (const line of formatTeardown(
          await runTeardown(store, { email, dryRun: true })
        )) {
          console.log(line);
        }
      }
      printSummary("Would create:", plan);
      console.log("Dry run: nothing was written.");
      return;
    }

    if (existing && !regenerate) {
      console.log(
        `Demo club "${DEMO_CLUB_NAME}" already exists. Nothing to do. Use --regenerate to rebuild it.`
      );
      return;
    }
    if (existing) {
      console.log(
        await removeDemoMedia(db, {
          token: blobToken(process.env),
          dryRun: false,
        })
      );
      for (const line of formatTeardown(
        await runTeardown(store, { email, dryRun: false })
      )) {
        console.log(line);
      }
    }

    const [pre, post] = await Promise.all([
      loadSystemTemplate(db, SYSTEM_WELLNESS_CODE),
      loadSystemTemplate(db, SYSTEM_RPE_CODE),
    ]);
    if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new Error(
        "A user with the demo email already exists. Run demo-club:teardown first."
      );
    }

    const password = randomBytes(PASSWORD_BYTES).toString("base64url");
    try {
      const clubId = await createDemoAccess(db, email, password);
      const { firstPlayerToken, teamId, players } = await writeDemoData(
        db,
        {
          clubId,
          pre,
          post,
          wellnessLimits:
            DEFAULT_NEW_TEAM_WELLNESS_LIMITS as Prisma.InputJsonValue,
        },
        plan
      );
      const token = blobToken(process.env);
      if (token) {
        const media = await uploadDemoMedia(db, {
          token,
          clubId,
          teamId,
          players,
        });
        console.log(
          `Media: crest ${media.crest ? "uploaded" : "missing"}, ${media.photos}/${players.length} player photos.`
        );
      } else {
        console.log(
          "Media: BLOB_READ_WRITE_TOKEN is not set, so the club has no crest or photos."
        );
      }
      printResult({ email, password, credentialsFile, firstPlayerToken });
    } catch (error) {
      console.error(
        "Seeding stopped part-way. Rerun with --regenerate, or run demo-club:teardown."
      );
      throw error;
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  const url = process.env.DATABASE_URL ?? "";
  if (error instanceof FlagError || error instanceof TeardownRefusedError) {
    console.error(error.message);
  } else {
    console.error(
      redactSecrets(error instanceof Error ? error.message : String(error), url)
    );
  }
  process.exitCode = 1;
});
