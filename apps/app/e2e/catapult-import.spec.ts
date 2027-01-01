import {
  expect,
  type Locator,
  type Page,
  type TestInfo,
  test,
} from "@playwright/test";
import type { PrismaClient } from "@repo/database/e2e-client";
import { catapultCsv } from "@repo/football-data/__tests__/catapult-fixture";

const CSV_NAMES = [
  "Luma Fable",
  "Tavi Quartz",
  "Orin Fern",
  "Pexa Ember",
  "Sova Dusk",
  "Nilo Grove",
  "Yara Frost",
  "Ivo Comet",
  "Kivi Cloud",
  "Zeni Vale",
  "Runi Flare",
  "Miro Moss",
];
const UNCLEAR_CSV_NAME = "Miro Moss";
const UNCLEAR_ROSTER_NAME = "Miro Musgo";
const SUBSTITUTED = "Luma Fable";
const SUBSTITUTE = "Runi Flare";
const FORBIDDEN = /acwr|hr max|hr load|bpm|lpm|frecuencia card/i;

let db: PrismaClient;

async function seedTeam(email: string) {
  const membership = await db.membership.findFirstOrThrow({
    where: { user: { email }, hasAllTeams: true },
    select: { clubId: true },
  });
  const { clubId } = membership;
  const team = await db.team.create({
    data: {
      clubId,
      name: `Catapult E2E ${Date.now()}`,
      timezone: "Europe/Madrid",
    },
    select: { id: true },
  });
  const players = new Map<string, string>();
  for (const csvName of CSV_NAMES) {
    const name = csvName === UNCLEAR_CSV_NAME ? UNCLEAR_ROSTER_NAME : csvName;
    const player = await db.player.create({
      data: { teamId: team.id, name },
      select: { id: true },
    });
    players.set(name, player.id);
  }
  const id = (name: string): string => {
    const found = players.get(name);
    if (found === undefined) {
      throw new Error(`Unknown fixture player ${name}`);
    }
    return found;
  };
  const base = { clubId, teamId: team.id, timezone: "Europe/Madrid" };
  const starters = [...players.keys()].filter((name) => name !== SUBSTITUTE);
  const match = await db.teamSession.create({
    data: {
      ...base,
      title: "Partido vs Naval",
      type: "MATCH",
      startsAt: new Date("2023-03-18T17:00:00Z"),
      endsAt: new Date("2023-03-18T18:35:00Z"),
      lineup: {
        create: {
          formation: "F_4_4_2",
          players: {
            create: [
              ...starters.map((name, sortOrder) => ({
                playerId: id(name),
                role: "STARTER" as const,
                sortOrder,
              })),
              {
                playerId: id(SUBSTITUTE),
                role: "BENCH" as const,
                sortOrder: 0,
              },
            ],
          },
          substitutions: {
            create: {
              minute: 45,
              playerOutId: id(SUBSTITUTED),
              playerInId: id(SUBSTITUTE),
            },
          },
        },
      },
    },
    select: { id: true },
  });
  const training = await db.teamSession.create({
    data: {
      ...base,
      title: "Fable XI v Quartz XI",
      type: "TRAINING",
      startsAt: new Date("2023-03-15T18:00:00Z"),
      endsAt: new Date("2023-03-15T19:20:00Z"),
    },
    select: { id: true },
  });
  return { teamId: team.id, matchId: match.id, trainingId: training.id, id };
}

let fixture: Awaited<ReturnType<typeof seedTeam>>;

function credentials(): { email: string; password: string } {
  const email = process.env.E2E_STAFF_EMAIL;
  const password = process.env.E2E_STAFF_PASSWORD;
  if (!(email && password)) {
    throw new Error("Set E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD.");
  }
  return { email, password };
}

test.beforeAll(async () => {
  const { getDatabase } = await import("@repo/database/e2e-client");
  db = getDatabase();
  fixture = await seedTeam(credentials().email);
});

test.afterAll(async () => {
  await db.team.delete({ where: { id: fixture.teamId } });
  await db.$disconnect();
});

test.beforeEach(async ({ page, context, baseURL }) => {
  const { email, password } = credentials();
  await context.addCookies([
    { name: "loadzone_active_team", value: fixture.teamId, url: baseURL },
  ]);
  await page.goto("/sign-in", { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "Correo electrónico" }).fill(email);
  await page.getByRole("textbox", { name: "Contraseña" }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((next) => !next.pathname.startsWith("/sign-in"));
});

async function chooseCsv(
  page: Page,
  csv: string,
  name = "catapult.csv"
): Promise<void> {
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importar Catapult" }).click();
  await (await picker).setFiles({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
}

async function openPreview(page: Page, csv = catapultCsv): Promise<Locator> {
  await chooseCsv(page, csv);
  const dialog = page.getByRole("dialog", { name: "Importar Catapult" });
  await expect(dialog).toBeVisible();
  return dialog;
}

const row = (dialog: Locator, csvName: string): Locator =>
  dialog.getByRole("listitem").filter({
    has: dialog.page().getByLabel(`Jugador para ${csvName}`, { exact: true }),
  });

const minutes = (dialog: Locator, csvName: string): Locator =>
  dialog.getByRole("textbox", { name: `Minutos de ${csvName}`, exact: true });

const capture = (
  page: Page,
  testInfo: TestInfo,
  name: string
): Promise<Buffer> =>
  page.screenshot({
    path: testInfo.outputPath(`${name}.png`),
    style: "nextjs-portal { display: none; }",
  });

const sideways = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const storedLoads = (teamSessionId: string) =>
  db.externalLoad.findMany({
    where: { teamSessionId },
    select: { playerId: true, split: true, minutesPlayed: true },
  });

const storedAliases = async (): Promise<string[]> => {
  const aliases = await db.playerAlias.findMany({
    where: { teamId: fixture.teamId },
    select: { normalizedName: true },
  });
  return aliases.map(({ normalizedName }) => normalizedName).sort();
};

test("imports a match with lineup minutes, leaves an unclear name out, then replaces it", async ({
  page,
}, testInfo) => {
  const { matchId, id } = fixture;

  await page.goto(`/sessions/${matchId}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Guardar alineación" }).click();
  await expect
    .poll(() =>
      db.sessionAttendance.count({ where: { teamSessionId: matchId } })
    )
    .toBe(12);

  let dialog = await openPreview(page);
  await expect(dialog.getByRole("listitem")).toHaveCount(12);
  await expect(dialog).toContainText("15 mar 2023");
  await expect(dialog).toContainText("El título del CSV");
  await expect(dialog).toContainText("La fecha del CSV");
  await expect(dialog).toContainText("18 mar 2023");
  await capture(page, testInfo, "0-preview-warnings");
  await expect(minutes(dialog, "Tavi Quartz")).toHaveValue("95");
  await expect(minutes(dialog, SUBSTITUTED)).toHaveValue("45");
  await expect(minutes(dialog, SUBSTITUTE)).toHaveValue("50");
  await expect(row(dialog, SUBSTITUTED)).toContainText("Muestra corta");
  await expect(row(dialog, UNCLEAR_CSV_NAME)).toContainText("Sin emparejar");
  await expect(minutes(dialog, UNCLEAR_CSV_NAME)).toHaveCount(0);
  await expect(dialog).toContainText("11 de 12 se importan");

  await expect(row(dialog, "Tavi Quartz")).toContainText("106,6");
  await minutes(dialog, "Tavi Quartz").fill("80");
  await expect(row(dialog, "Tavi Quartz")).toContainText("126,5");
  await expect(row(dialog, "Tavi Quartz")).not.toContainText("106,6");
  await minutes(dialog, "Tavi Quartz").fill("95");

  await row(dialog, UNCLEAR_CSV_NAME).scrollIntoViewIfNeeded();
  await capture(page, testInfo, "1-preview-one-unmatched");
  expect(await storedLoads(matchId)).toEqual([]);
  expect(await storedAliases()).toEqual([]);

  await dialog.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("11 jugadores emparejados · pulso ignorado")
  ).toBeVisible();
  expect(await storedLoads(matchId)).toHaveLength(33);
  expect(await storedAliases()).not.toContain("MIRO MOSS");

  dialog = await openPreview(page);
  await expect(dialog).toContainText(
    "ya tiene una importación de Catapult con 11 jugadores"
  );
  await expect(row(dialog, UNCLEAR_CSV_NAME)).toContainText("Sin emparejar");
  await expect(row(dialog, "Tavi Quartz")).toContainText("Alias confirmado");
  await dialog
    .getByLabel(`Jugador para ${UNCLEAR_CSV_NAME}`, { exact: true })
    .click();
  await page.getByRole("option", { name: UNCLEAR_ROSTER_NAME }).click();
  await expect(minutes(dialog, UNCLEAR_CSV_NAME)).toHaveValue("95");
  await expect(dialog).toContainText("12 de 12 se importan");
  await expect(page.getByText("Carga externa importada")).toBeHidden();
  await capture(page, testInfo, "2-preview-all-matched");
  await dialog.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(dialog).toBeHidden();

  const summary = page.getByText(
    "12 jugadores emparejados · pulso ignorado · 2 con minutos parciales"
  );
  await expect(summary).toBeVisible();
  const stored = await storedLoads(matchId);
  expect(stored).toHaveLength(36);
  expect([...new Set(stored.map(({ split }) => split))].sort()).toEqual([
    "1st.half",
    "2nd.half",
    "all",
  ]);
  expect(
    stored.find(
      ({ playerId, split }) => playerId === id(SUBSTITUTED) && split === "all"
    )?.minutesPlayed
  ).toBe(45);
  expect(await storedAliases()).toHaveLength(12);

  await page.reload({ waitUntil: "networkidle" });
  await expect(summary).toBeVisible();
  const section = page.getByRole("region", { name: "Carga externa" });
  await expect(section).toContainText("zonas 4 y 5");
  await expect(section).toContainText("Catapult");
  const rates = section.getByRole("table", {
    name: "Carga externa por minuto",
  });
  const halves = section.getByRole("table", {
    name: "Comparación entre mitades",
  });
  await expect(rates.getByRole("rowheader")).toHaveCount(12);
  await expect(halves.getByRole("rowheader")).toHaveCount(10);
  const short = section.getByRole("row", { name: SUBSTITUTED });
  await expect(short).toHaveCount(1);
  await expect(short).toContainText("Muestra corta");
  await expect(short).toContainText("225");
  const full = rates.getByRole("row", { name: "Tavi Quartz" });
  await expect(full).toContainText("106,6");
  await expect(full).not.toContainText("Muestra corta");
  await expect(halves.getByRole("row", { name: "Tavi Quartz" })).toContainText(
    "%"
  );
  for (const table of [rates, halves]) {
    expect(
      await table.evaluate(
        ({ parentElement }) =>
          (parentElement?.scrollWidth ?? 0) - (parentElement?.clientWidth ?? 0)
      )
    ).toBeLessThanOrEqual(0);
  }
  expect(await section.innerText()).not.toMatch(FORBIDDEN);
  await capture(page, testInfo, "3-summary");
  await section.getByText("La caída compara").scrollIntoViewIfNeeded();
  await capture(page, testInfo, "4-comparison");

  dialog = await openPreview(page);
  await expect(row(dialog, UNCLEAR_CSV_NAME)).toContainText("Alias confirmado");
  await expect(dialog).toContainText("con 12 jugadores");
  expect(await dialog.innerText()).not.toMatch(FORBIDDEN);
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toBeHidden();
  expect(await storedLoads(matchId)).toHaveLength(36);
});

test("proposes 80 minutes on a training, stores edits and rejects other files", async ({
  page,
}, testInfo) => {
  const { trainingId, id } = fixture;
  await page.goto(`/sessions/${trainingId}`, { waitUntil: "networkidle" });

  await chooseCsv(page, "jugador,minutos\nLuma Fable,80", "otro.csv");
  await expect(
    page.getByText("Este archivo no es un CSV de Catapult válido")
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await storedLoads(trainingId)).toEqual([]);

  const dialog = await openPreview(page);
  await expect(dialog).not.toContainText("El título del CSV");
  await expect(dialog).not.toContainText("La fecha del CSV");
  await expect(dialog).toContainText("Se proponen 80");
  await expect(minutes(dialog, "Tavi Quartz")).toHaveValue("80");

  await minutes(dialog, "Tavi Quartz").fill("");
  const confirm = dialog.getByRole("button", { name: "Confirmar importación" });
  await expect(confirm).toBeDisabled();
  await minutes(dialog, "Tavi Quartz").fill("59");
  await expect(row(dialog, "Tavi Quartz")).toContainText("Muestra corta");

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    expect(
      await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)
    ).toBeLessThanOrEqual(0);
    await expect(confirm).toBeInViewport();
    await capture(page, testInfo, `preview-${width}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("jugadores emparejados · pulso ignorado")
  ).toContainText("1 con minutos parciales");
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await capture(page, testInfo, "summary-390");
  const stored = await storedLoads(trainingId);
  expect(
    stored
      .filter(({ playerId }) => playerId === id("Tavi Quartz"))
      .map(({ minutesPlayed }) => minutesPlayed)
  ).toEqual([59, 59, 59]);
});
