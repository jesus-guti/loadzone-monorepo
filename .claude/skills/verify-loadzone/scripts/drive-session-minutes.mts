// QA staff creates a training on the calendar, records exact minutes in its sheet, and the stored rows are read back.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  chromium,
  type Page,
} from "../../../../node_modules/@playwright/test/index.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const url =
  readFileSync(join(root, "apps/player/.env.local"), "utf8")
    .match(/^DATABASE_URL=(.*)$/m)?.[1]
    ?.replace(/["']/g, "") ?? "";
if (!new URL(url).hostname.startsWith("ep-small-fog-")) {
  throw new Error("REFUSED: not staging");
}
process.env.DATABASE_URL = url;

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

const BASE = process.env.APP_BASE_URL ?? "http://localhost:3100";
const evidence = join(
  root,
  ".scratch/verify-evidence",
  `minutes-${new Date().toISOString().replace(/[:.]/g, "-")}`
);
mkdirSync(evidence, { recursive: true });

const { getDatabase } = await import(
  "../../../../packages/database/e2e-client"
);
const db = getDatabase();
const startedAt = new Date();
const mine = {
  club: { slug: constant("CLUB_SLUG") },
  createdAt: { gte: startedAt },
};
const result: Record<string, unknown> = {};
const failures: string[] = [];
const check = (name: string, actual: unknown, expected: unknown): void => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  result[name] = { ok, actual };
  if (!ok) {
    failures.push(name);
  }
  console.log(ok ? "OK  " : "FAIL", name, JSON.stringify(actual));
};
const shot = (target: Page, name: string) =>
  target.screenshot({ path: join(evidence, `${name}.png`) });
const overflow = (target: Page) =>
  target.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  timezoneId: "Europe/Madrid",
  locale: "es-ES",
});
context.setDefaultTimeout(20_000);
const page = await context.newPage();
const errors: string[] = [];
page.on("console", (message) => {
  if (message.type() === "error") {
    errors.push(message.text().slice(0, 400));
  }
});
try {
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await page.getByLabel("Correo electrónico").fill(constant("STAFF_EMAIL"));
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill(constant("STAFF_PASSWORD"));
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((to) => !to.pathname.startsWith("/sign-in"));

  await page.goto(`${BASE}/sessions`);
  await page.getByRole("button", { name: "Mes" }).waitFor();
  await shot(page, "1-calendar");

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
  }).format(startedAt);
  await page.getByRole("link", { name: `Crear sesión el ${today}` }).click();
  await page.waitForURL(`**/sessions/new?date=${today}`);
  await page.getByLabel("Hora").fill("08:00");
  await page.getByRole("textbox", { name: "Minutos previstos" }).fill("63");
  await page.waitForTimeout(500);
  await shot(page, "2-create");
  await page.getByRole("button", { name: "Crear sesión" }).click();
  await page.waitForURL(`${BASE}/sessions`);
  const created = await db.teamSession.findFirstOrThrow({
    where: { ...mine, type: "TRAINING" },
  });
  check(
    "planned 63 sets the end, not the record",
    [
      (created.endsAt.getTime() - created.startsAt.getTime()) / 60_000,
      created.sharedMinutes,
    ],
    [63, null]
  );

  const chip = page.locator(`a[href="/sessions/${created.id}"]`);
  await chip.first().click();
  const team = page.getByRole("textbox", { name: "Minutos del equipo" });
  await team.waitFor();
  await page.waitForTimeout(500);
  check("sheet opens on the planned length", await team.inputValue(), "63");
  check(
    "selected day is highlighted",
    await page.locator('li[aria-current="date"]').count(),
    1
  );
  check("no sideways overflow at 390", await overflow(page), 0);
  await shot(page, "3-training-sheet");
  const chipText = await chip.first().innerText();
  const sheetText = await page
    .getByRole("region", { name: "Sesión" })
    .innerText();
  check(
    "calendar and sheet show the typed hour",
    [chipText.match(/\d\d:\d\d/)?.[0], sheetText.match(/\d\d:\d\d/)?.[0]],
    ["08:00", "08:00"]
  );

  await page
    .getByRole("button", { name: "Añadir 5 minutos: Minutos del equipo" })
    .click();
  check("+5 from 63", await team.inputValue(), "68");
  await page
    .getByRole("button", { name: "Quitar 1 minuto: Minutos del equipo" })
    .click();
  check("-1 from 68", await team.inputValue(), "67");
  await team.fill("50");
  await team.blur();
  await team.click();
  await page.keyboard.type("67");
  check("typing replaces the value", await team.inputValue(), "67");

  const players = page.getByRole("textbox", { name: /^Minutos de / });
  const name = (
    (await players.first().getAttribute("aria-label")) ?? ""
  ).replace("Minutos de ", "");
  await players.first().fill("45");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.getByText("Sesión guardada").waitFor();
  await shot(page, "4-saved");
  const stored = await db.teamSession.findUniqueOrThrow({
    where: { id: created.id },
    include: {
      attendance: {
        where: { minutesPlayed: { not: null } },
        select: { minutesPlayed: true, player: { select: { name: true } } },
      },
    },
  });
  check("team minutes stored", stored.sharedMinutes, 67);
  check("only the exception is stored", stored.attendance, [
    { minutesPlayed: 45, player: { name } },
  ]);

  await page.reload();
  await team.waitFor();
  await page.getByRole("button", { name, exact: true }).tap();
  check(
    "tapping the photo shows the name",
    await page.getByRole("dialog").innerText(),
    name
  );
  await page.waitForTimeout(300);
  await shot(page, "4b-photo-name");
  await page.keyboard.press("Escape");
  check(
    "reload keeps both values",
    [await team.inputValue(), await players.first().inputValue()],
    ["67", "45"]
  );
  await page.setViewportSize({ width: 360, height: 640 });
  check("no sideways overflow at 360", await overflow(page), 0);
  await shot(page, "5-small-phone");
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole("link", { name: "Editar sesión" }).click();
  await page.waitForURL("**/edit");
  await page.getByLabel("Título").fill("QA minutos exactos");
  await page.waitForTimeout(500);
  await shot(page, "6-edit");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.waitForURL(`${BASE}/sessions/${created.id}`);
  await page.getByRole("heading", { name: "QA minutos exactos" }).waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(500);
  check(
    "calendar strip shows the new title",
    await chip
      .first()
      .innerText()
      .then((text) => text.includes("QA minutos")),
    true
  );
  await shot(page, "7-desktop-sheet");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);
  check(
    "wide screen keeps the whole month beside the sheet",
    [
      await page.getByRole("link", { name: /^Crear sesión el / }).count(),
      await page.getByRole("list", { name: "Semana" }).count(),
      await overflow(page),
    ],
    [42, 0, 0]
  );
  await shot(page, "7b-wide-sheet");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(500);
  await shot(page, "7c-full-hd-sheet");
  await page.getByRole("link", { name: "Editar sesión" }).click();
  await page.waitForURL("**/edit");
  await page.getByLabel("Título").waitFor();
  await page.waitForTimeout(500);
  await shot(page, "7d-full-hd-edit");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("link", { name: "Volver al calendario" }).click();
  await page.waitForURL(`${BASE}/sessions`);
  await page.getByRole("button", { name: "Mes" }).waitFor();
  await page.waitForTimeout(500);
  await shot(page, "8-desktop-calendar");

  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const other = new Date(`${today}T12:00:00Z`);
  other.setUTCDate(other.getUTCDate() + (weekday === 0 ? -1 : 1));
  const otherDay = other.toISOString().slice(0, 10);
  const handle = await page
    .getByRole("button", { name: "Arrastrar QA minutos exactos a otro día" })
    .boundingBox();
  const target = await page
    .getByRole("link", { name: `Crear sesión el ${otherDay}` })
    .boundingBox();
  if (!(handle && target)) {
    throw new Error("drag source or target not visible");
  }
  await page.mouse.move(handle.x + 4, handle.y + 8);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y + 40, { steps: 15 });
  await page.mouse.up();
  await page.getByText("Sesión movida").waitFor();
  const moved = await db.teamSession.findUniqueOrThrow({
    where: { id: created.id },
    select: { startsAt: true },
  });
  check(
    "dragging keeps the hour",
    moved.startsAt.toISOString(),
    `${otherDay}T08:00:00.000Z`
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/sessions/new?date=${today}`);
  await page.getByRole("button", { name: "Partido", exact: true }).click();
  await page.getByLabel("Hora").fill("09:00");
  await page.getByRole("button", { name: "Crear sesión" }).click();
  await page.getByRole("button", { name: "Guardar alineación" }).waitFor();
  await page.waitForTimeout(500);
  check("match sheet has no sideways overflow", await overflow(page), 0);
  await shot(page, "9-match-sheet");
} catch (cause) {
  await shot(page, "error");
  failures.push(String(cause));
  console.error(cause);
} finally {
  const removed = await db.teamSession.deleteMany({ where: mine });
  console.log("removed sessions", removed.count);
  result.consoleErrors = [...new Set(errors)];
  result.failures = failures;
  writeFileSync(join(evidence, "result.json"), JSON.stringify(result, null, 2));
  await browser.close();
  await db.$disconnect();
}
console.log("console errors", JSON.stringify(result.consoleErrors, null, 1));
console.log(evidence);
process.exit(failures.length === 0 ? 0 : 1);
