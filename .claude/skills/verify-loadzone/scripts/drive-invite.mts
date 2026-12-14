// QA coordinator invites a fresh staff email, then the invitee accepts in a clean browser.
// Records where the invitee ends up. Never prints the accept URL or passwords.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../../../../node_modules/@playwright/test/index.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const dbUrl =
  readFileSync(join(root, "apps/app/.env.local"), "utf8")
    .match(/^DATABASE_URL=(.*)$/m)?.[1]
    ?.replace(/["']/g, "") ?? "";
if (!new URL(dbUrl).hostname.startsWith("ep-small-fog-")) {
  throw new Error("REFUSED: not staging");
}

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
const ROLE = process.env.INVITE_ROLE ?? "COORDINATOR";
const stamp = Date.now();
const inviteeEmail = `qa-invite-${stamp}@loadzone.local`;
const inviteePassword = `QaInvite!${stamp}`;
const evidence = join(
  root,
  ".scratch/verify-evidence",
  `invite-${new Date().toISOString().replace(/[:.]/g, "-")}`
);
mkdirSync(evidence, { recursive: true });

const waitForCsrf = (page: {
  waitForFunction: (fn: () => boolean) => Promise<unknown>;
}) =>
  page.waitForFunction(() => {
    const input = document.querySelector<HTMLInputElement>(
      'input[name="csrfToken"]'
    );
    return Boolean(input?.value);
  });

const browser = await chromium.launch();
const result: Record<string, unknown> = { inviteeEmail, role: ROLE };
try {
  const staff = await browser.newPage();
  await staff.goto(`${BASE}/sign-in`);
  await waitForCsrf(staff);
  await staff.getByLabel("Correo electrónico").fill(constant("STAFF_EMAIL"));
  await staff
    .getByLabel("Contraseña", { exact: true })
    .fill(constant("STAFF_PASSWORD"));
  await staff.getByRole("button", { name: "Iniciar sesión" }).click();
  await staff.waitForURL((url) => !url.pathname.startsWith("/sign-in"), {
    timeout: 120_000,
  });
  await staff.goto(`${BASE}/settings/usuarios`, { timeout: 180_000 });
  await staff.getByLabel("Email").fill(inviteeEmail);
  await staff.locator("#staff-invite-role").selectOption(ROLE);
  await staff.getByRole("button", { name: "Enviar invitación" }).click();
  const field = staff.getByLabel("Enlace de aceptación");
  await field.waitFor({ timeout: 60_000 });
  const acceptUrl = new URL(await field.inputValue());
  const acceptPath = acceptUrl.pathname;
  await staff.close();

  const context = await browser.newContext();
  const invitee = await context.newPage();
  const consoleErrors: string[] = [];
  invitee.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text().slice(0, 300));
    }
  });
  const navigations: string[] = [];
  invitee.on("framenavigated", (frame) => {
    if (frame === invitee.mainFrame()) {
      navigations.push(new URL(frame.url()).pathname);
    }
  });
  await invitee.goto(`${BASE}${acceptPath}`, { timeout: 180_000 });
  await invitee.screenshot({ path: join(evidence, "1-invite.png") });
  await invitee.getByLabel("Contraseña").fill(inviteePassword);
  const started = Date.now();
  await invitee.getByRole("button", { name: "Crear cuenta y unirme" }).click();
  await invitee.waitForTimeout(Number(process.env.WATCH_MS ?? 45_000));
  result.secondsWatched = (Date.now() - started) / 1000;
  result.finalPath = new URL(invitee.url()).pathname;
  result.finalSearch = new URL(invitee.url()).search.replace(
    /email=[^&]*/,
    "email=<redacted>"
  );
  result.navigations = navigations.filter(
    (path) => !path.startsWith("/invite/")
  );
  result.submitDisabled = await invitee
    .getByRole("button", { name: "Crear cuenta y unirme" })
    .isDisabled()
    .catch(() => "button gone");
  result.headings = await invitee.getByRole("heading").allInnerTexts();
  result.consoleErrors = consoleErrors.filter(
    (line) => !line.includes(acceptPath)
  );
  await invitee.screenshot({ path: join(evidence, "2-after-submit.png") });

  // Old flow: the form stops on a "go to sign in" link. Follow it like a user.
  const signInLink = invitee.getByRole("link", { name: "Ir a iniciar sesión" });
  if (await signInLink.isVisible().catch(() => false)) {
    await signInLink.click();
  }
  if (new URL(invitee.url()).pathname.startsWith("/sign-in")) {
    await waitForCsrf(invitee);
    await invitee.getByLabel("Correo electrónico").fill(inviteeEmail);
    await invitee
      .getByLabel("Contraseña", { exact: true })
      .fill(inviteePassword);
    navigations.length = 0;
    await invitee.getByRole("button", { name: "Iniciar sesión" }).click();
    await invitee.waitForTimeout(Number(process.env.WATCH_MS ?? 45_000));
    result.afterSignInPath = new URL(invitee.url()).pathname;
    result.afterSignInNavigations = navigations.slice(0, 30);
    result.afterSignInNavigationCount = navigations.length;
    result.afterSignInText = (await invitee.locator("body").innerText()).slice(
      0,
      400
    );
    await invitee.screenshot({ path: join(evidence, "3-after-sign-in.png") });
  }
} finally {
  writeFileSync(
    join(evidence, "result.json"),
    `${JSON.stringify(result, null, 2)}\n`
  );
  console.log(JSON.stringify(result, null, 2));
  console.log(`evidence: ${evidence}`);
  await browser.close();
}
