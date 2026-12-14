// QA player submits a post-session RPE, then staff opens Carga. Never prints the player token.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../../../../node_modules/@playwright/test/index.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const url =
  readFileSync(join(root, "apps/player/.env.local"), "utf8")
    .match(/^DATABASE_URL=(.*)$/m)?.[1]
    ?.replace(/["']/g, "") ?? "";
if (!new URL(url).hostname.startsWith("ep-small-fog-")) {
  throw new Error("REFUSED: not staging");
}
process.env.DATABASE_URL = url;

// Test-only values, defined in packages/database/scripts/seed-age-band-qa.ts
const seed = readFileSync(
  join(root, "packages/database/scripts/seed-age-band-qa.ts"),
  "utf8"
);
const constant = (name: string): string => {
  const value = seed.match(new RegExp(`const ${name} = "([^"]+)"`))?.[1];
  if (value === undefined) {
    throw new Error(`Seed constant not found: ${name}`);
  }
  return value;
};

const RPE = 7;
const PLAYER = "QA Guided 12";
const evidence = join(
  root,
  ".scratch/verify-evidence",
  new Date().toISOString().replace(/[:.]/g, "-")
);
mkdirSync(evidence, { recursive: true });

const { getDatabase } = await import(
  "../../../../packages/database/e2e-client"
);
const db = getDatabase();
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
}).format(new Date());
const player = await db.player.findFirstOrThrow({
  where: { name: PLAYER, team: { club: { slug: constant("CLUB_SLUG") } } },
  select: { id: true, token: true },
});
const where = { playerId: player.id, date: new Date(`${today}T00:00:00.000Z`) };
const before = await db.dailyEntry.findFirst({
  where,
  select: { id: true, rpe: true },
});
if (before) {
  throw new Error(
    `REFUSED: ${PLAYER} already has an entry for ${today}; not overwriting it`
  );
}

const browser = await chromium.launch();
let created: string | undefined;
try {
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await phone.goto(`http://localhost:3103/${player.token}`, {
    waitUntil: "networkidle",
    timeout: 120_000,
  });
  await phone.getByRole("tab", { name: "Post-sesión" }).click();
  const slider = phone.getByRole("slider", { name: "Valor de 0 a 10" });
  await slider.focus();
  await slider.press("Home");
  for (let step = 0; step < RPE; step++) {
    await slider.press("ArrowRight");
  }
  await phone.screenshot({ path: join(evidence, "1-player-filled.png") });
  await phone.getByRole("tabpanel").getByRole("button").last().click();

  let entry: { id: string; rpe: number | null } | null = null;
  for (let attempt = 0; attempt < 30 && entry?.rpe == null; attempt++) {
    await phone.waitForTimeout(1000);
    entry = await db.dailyEntry.findFirst({
      where,
      select: { id: true, rpe: true },
    });
  }
  created = entry?.id;
  await phone.screenshot({ path: join(evidence, "2-player-submitted.png") });
  if (entry?.rpe !== RPE) {
    throw new Error(
      `FAIL: stored RPE is ${entry?.rpe ?? "missing"}, expected ${RPE}`
    );
  }

  const staff = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  // The first submit is sometimes rejected for CSRF; report every retry so it stays visible.
  let signedIn = false;
  for (let attempt = 1; attempt <= 3 && !signedIn; attempt++) {
    await staff.goto("http://localhost:3100/sign-in", {
      waitUntil: "networkidle",
      timeout: 120_000,
    });
    await staff
      .getByRole("textbox", { name: "Correo electrónico" })
      .fill(constant("STAFF_EMAIL"));
    await staff
      .getByRole("textbox", { name: "Contraseña" })
      .fill(constant("STAFF_PASSWORD"));
    await staff.getByRole("button", { name: "Iniciar sesión" }).click();
    signedIn = await staff
      .waitForURL((next: URL) => !next.pathname.startsWith("/sign-in"), {
        timeout: 45_000,
      })
      .then(
        () => true,
        () => false
      );
    if (!signedIn) {
      console.log(
        `staff sign-in attempt ${attempt} failed at ${new URL(staff.url()).search || "/sign-in"}`
      );
      await staff.screenshot({
        path: join(evidence, `sign-in-failed-${attempt}.png`),
      });
    }
  }
  if (!signedIn) {
    throw new Error("FAIL: staff sign-in");
  }
  await staff.goto("http://localhost:3100/carga", {
    waitUntil: "networkidle",
    timeout: 120_000,
  });
  const download = staff
    .waitForEvent("download", { timeout: 15_000 })
    .catch(() => null);
  await staff.getByRole("button", { name: "Exportar" }).click();
  const file = await download;
  if (!file) {
    throw new Error("FAIL: Carga export did not download");
  }
  await file.saveAs(join(evidence, "4-carga.csv"));
  const rows = readFileSync(join(evidence, "4-carga.csv"), "utf8")
    .split(/\r?\n/)
    .map((row) => row.split(";"));
  const column = rows[1]?.indexOf(today) ?? -1;
  const shown = rows.find((row) => row[0] === PLAYER)?.[column];
  if (column < 0 || shown !== String(RPE)) {
    throw new Error(`FAIL: Carga shows ${shown ?? "nothing"} for ${today}`);
  }
  await staff
    .getByRole("row", { name: new RegExp(`${PLAYER}\\b`) })
    .first()
    .scrollIntoViewIfNeeded();
  await staff.screenshot({ path: join(evidence, "3-staff-carga.png") });

  writeFileSync(
    join(evidence, "result.json"),
    JSON.stringify(
      {
        date: today,
        player: PLAYER,
        storedRpe: entry.rpe,
        cargaRpe: Number(shown),
      },
      null,
      2
    )
  );
  console.log(`PASS: stored RPE ${entry.rpe}; Carga shows ${shown}`);
} finally {
  // Remove only the row this run created, so the journey can run again today.
  if (created) {
    await db.dailyEntry.delete({ where: { id: created } });
  }
  await browser.close();
  await db.$disconnect();
  console.log(`evidence: ${evidence}`);
}
