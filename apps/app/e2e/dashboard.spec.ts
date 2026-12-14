import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";

mkdirSync("/opt/cursor/artifacts", { recursive: true });

const JUGADOR_PARAM_RE = /jugador=/;

const seed = readFileSync(
  resolve(process.cwd(), "packages/database/scripts/seed-age-band-qa.ts"),
  "utf8"
);

function seedConstant(name: string): string {
  const match = seed.match(new RegExp(`const ${name} = "([^"]+)"`));
  const value = match?.[1];
  if (!value) {
    throw new Error(`missing seed constant ${name}`);
  }
  return value;
}

const FIRST_PLAYER = "QA Assisted 08";
const NEXT_PLAYER = "QA Guided 12";

async function signIn(page: Page): Promise<void> {
  const email = seedConstant("STAFF_EMAIL");
  const password = seedConstant("STAFF_PASSWORD");

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await page.goto("/sign-in", { waitUntil: "networkidle" });
    await page.getByRole("textbox", { name: "Correo electrónico" }).fill(email);
    await page.getByRole("textbox", { name: "Contraseña" }).fill(password);
    const submit = page.getByRole("button", { name: "Iniciar sesión" });
    await expect(submit).toBeEnabled();
    await submit.click();
    const signedIn = await page
      .waitForURL((next) => !next.pathname.startsWith("/sign-in"), {
        timeout: 45_000,
      })
      .then(
        () => true,
        () => false
      );
    if (signedIn) {
      return;
    }
    console.log(`staff sign-in attempt ${attempt} stayed on the sign-in page`);
  }

  throw new Error("FAIL: staff sign-in");
}

async function pageMarker(page: Page): Promise<unknown> {
  return page.evaluate(() => Reflect.get(window, "__lzDashboard"));
}

test("switches players from the selector and the arrows without a full reload", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(JUGADOR_PARAM_RE);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    FIRST_PLAYER
  );
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();

  await page.screenshot({
    path: "/opt/cursor/artifacts/dashboard-1440.png",
    fullPage: true,
  });

  await page.evaluate(() => {
    Object.assign(window, { __lzDashboard: 1 });
  });
  const before = page.url();
  await page.getByRole("button", { name: "Jugador siguiente" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(NEXT_PLAYER);
  await expect(page).not.toHaveURL(before);
  await expect(page).toHaveURL(JUGADOR_PARAM_RE);
  expect(await pageMarker(page)).toBe(1);

  await page.getByRole("combobox", { name: "Elegir jugador" }).click();
  await page.getByRole("combobox", { name: "Buscar jugador" }).fill("Assisted");
  await page.getByRole("option", { name: FIRST_PLAYER }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    FIRST_PLAYER
  );
  await expect(page).toHaveURL(before);
  expect(await pageMarker(page)).toBe(1);

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    FIRST_PLAYER
  );
  await expect(page).toHaveURL(before);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    FIRST_PLAYER
  );
  await page.screenshot({
    path: "/opt/cursor/artifacts/dashboard-390.png",
    fullPage: true,
  });
  const footer = page.locator("nav").filter({
    has: page.getByRole("link", { name: "Wellness" }),
  });
  await expect(footer.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await page.getByRole("button", { name: "Más" }).click();
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
});
