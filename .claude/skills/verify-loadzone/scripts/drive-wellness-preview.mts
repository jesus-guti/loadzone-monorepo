// QA staff adds a colour-scale question, sees it on the phone preview, publishes it, and the player sees the same.
// Restores the previous live version. Never prints the player token.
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

const QUESTION = "¿Cómo valoras el vestuario?";
const evidence = join(
  root,
  ".scratch/verify-evidence",
  `preview-${new Date().toISOString().replace(/[:.]/g, "-")}`
);
mkdirSync(evidence, { recursive: true });
const { getDatabase } = await import(
  "../../../../packages/database/e2e-client"
);
const db = getDatabase();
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

const browser = await chromium.launch();
const errors: string[] = [];
let restore: (() => Promise<void>) | undefined;
try {
  const staff = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  staff.setDefaultTimeout(30_000);
  staff.on("pageerror", (error) => errors.push(error.message.slice(0, 300)));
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
      console.log(`staff sign-in attempt ${attempt} failed`);
    }
  }
  if (!signedIn) {
    throw new Error("FAIL: staff sign-in");
  }

  await staff.goto("http://localhost:3100/settings/wellness", {
    waitUntil: "networkidle",
    timeout: 120_000,
  });
  const phone = staff.getByLabel("Vista previa en el móvil");
  await phone.waitFor();
  await staff.screenshot({ path: join(evidence, "1-builder.png") });

  await staff.getByRole("button", { name: "Añadir pregunta" }).click();
  const dialog = staff.getByRole("dialog");
  await dialog.getByLabel("Pregunta", { exact: true }).fill(QUESTION);
  await dialog.getByRole("combobox").first().click();
  await staff.getByRole("option", { name: "Iconos" }).click();
  await dialog.getByRole("combobox").nth(1).click();
  await staff.getByRole("option", { name: "Escala de color" }).click();
  const dialogPhone = dialog.getByLabel("Vista previa en el móvil");
  check(
    "dialog phone shows the typed question",
    await dialogPhone.getByRole("heading", { name: QUESTION }).count(),
    1
  );
  await dialogPhone.getByRole("button", { name: "4", exact: true }).click();
  check(
    "dialog phone captions the pick",
    await dialogPhone.getByText("Satisfecho", { exact: true }).count(),
    1
  );
  await staff.screenshot({ path: join(evidence, "2-dialog.png") });
  await dialog.getByRole("button", { name: "Añadir", exact: true }).click();

  const team = await db.team.findFirstOrThrow({
    where: {
      club: { slug: constant("CLUB_SLUG") },
      checkInQuestionnaire: { isNot: null },
    },
    select: { id: true, checkInQuestionnaire: true },
  });
  const questionnaire = team.checkInQuestionnaire;
  if (!questionnaire?.liveVersionId) {
    throw new Error("QA team has no live version");
  }
  const previous = questionnaire.liveVersionId;
  const known = await db.questionnaireVersion.findMany({
    where: { questionnaireId: questionnaire.id },
    select: { id: true },
  });
  restore = async () => {
    await db.checkInQuestionnaire.update({
      where: { id: questionnaire.id },
      data: { liveVersionId: previous },
    });
    const removed = await db.questionnaireVersion.deleteMany({
      where: {
        questionnaireId: questionnaire.id,
        id: { notIn: known.map((version) => version.id) },
        items: { some: { label: QUESTION } },
        dailyEntries: { none: {} },
      },
    });
    check("test version removed", removed.count, 1);
  };

  await staff.getByRole("button", { name: /^Publicar versión/ }).click();
  await staff
    .getByRole("alertdialog")
    .getByRole("button", { name: "Publicar", exact: true })
    .click();
  await staff.getByText(/^Versión \d+ publicada$/).waitFor();
  const stored = await db.questionnaireItem.findFirstOrThrow({
    where: {
      label: QUESTION,
      version: { questionnaireId: questionnaire.id },
    },
    orderBy: { createdAt: "desc" },
    select: { presentation: true, options: true },
  });
  check(
    "stored scale",
    [stored.presentation, stored.options],
    [
      { icon: "colorFaces", kind: "icons" },
      [
        "Muy insatisfecho",
        "Insatisfecho",
        "Neutral",
        "Satisfecho",
        "Muy satisfecho",
      ].map((label, index) => ({ label, value: String(index + 1) })),
    ]
  );

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
  }).format(new Date());
  const player = await db.player.findFirstOrThrow({
    where: {
      teamId: team.id,
      isArchived: false,
      entries: { none: { date: new Date(`${today}T00:00:00.000Z`) } },
    },
    select: { token: true },
  });
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  mobile.setDefaultTimeout(30_000);
  mobile.on("pageerror", (error) => errors.push(error.message.slice(0, 300)));
  await mobile.goto(`http://localhost:3103/${player.token}`, {
    waitUntil: "networkidle",
    timeout: 120_000,
  });
  await mobile.getByRole("tab", { name: "Pre-sesión" }).click();
  await mobile.screenshot({ path: join(evidence, "3-player-start.png") });
  const heading = mobile.getByRole("heading", { name: QUESTION });
  for (let step = 0; step < 20 && !(await heading.isVisible()); step++) {
    const active = mobile.locator('section[aria-current="step"]');
    const slider = active.getByRole("slider");
    if (await slider.count()) {
      await slider.press("ArrowRight");
    } else {
      await active.locator("button[type=button]").nth(2).click();
    }
    await mobile.waitForTimeout(1200);
  }
  await mobile.screenshot({ path: join(evidence, "3b-player-scale.png") });
  await mobile.getByRole("button", { name: "4", exact: true }).click();
  await mobile.screenshot({ path: join(evidence, "4-player-faces.png") });
  await mobile.waitForTimeout(1000);
  check(
    "player summary",
    await mobile
      .getByRole("button", { name: `Editar ${QUESTION}` })
      .innerText(),
    `${QUESTION}\nSatisfecho · 4/5`
  );
  check("page errors", errors, []);
} finally {
  await restore?.();
  await browser.close();
  writeFileSync(join(evidence, "result.json"), JSON.stringify(result, null, 2));
  await db.$disconnect();
}
console.log(`Evidence: ${evidence}`);
if (failures.length > 0) {
  process.exitCode = 1;
}
