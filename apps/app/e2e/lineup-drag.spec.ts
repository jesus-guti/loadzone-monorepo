import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

mkdirSync("/opt/cursor/artifacts", { recursive: true });

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name !== "mobile") {
    return;
  }
  await page.addInitScript((query: string) => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (input: string): MediaQueryList => {
      const media = original(input);
      if (input === query) {
        Object.defineProperty(media, "matches", {
          configurable: true,
          get: () => false,
        });
      }
      return media;
    };
  }, FINE_POINTER_QUERY);
});

test(
  "drags Suplente Uno onto the empty post",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.goto("/lineup-drag-fixture");
    await expect(page.locator("[data-lineup-drag='on']")).toBeVisible();
    const source = page.getByRole("button", { name: /Suplente/ });
    const target = page.getByRole("button", { name: "Puesto 11, libre" });
    const sourceBox = await source.boundingBox();
    const targetBox = await target.boundingBox();
    if (!(sourceBox && targetBox)) {
      throw new Error("lineup drag boxes were not visible");
    }
    await page.mouse.move(
      sourceBox.x + sourceBox.width / 2,
      sourceBox.y + sourceBox.height / 2
    );
    await page.mouse.down();
    await page.mouse.move(
      targetBox.x + targetBox.width / 2,
      targetBox.y + targetBox.height / 2,
      { steps: 24 }
    );
    await expect(page.locator("[data-drag-source='true']")).toBeVisible();
    await expect(page.locator("[data-drag-source='true']")).toHaveClass(
      /opacity-40/
    );
    await expect(page.locator("[data-drop-active='true']")).toBeVisible();
    await expect(page.locator("[data-drop-active='true']")).toHaveClass(
      /outline-brand/
    );
    await page.screenshot({ path: "/opt/cursor/artifacts/lineup-drag.png" });
    await page.mouse.up();
    await expect(
      page.getByRole("button", { name: /Puesto 11,.*Suplente/ })
    ).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: "pasa a titular" })
    ).toBeVisible();
  }
);

test(
  "keyboard chooses the empty post without a drag",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.goto("/lineup-drag-fixture");
    const slot = page.getByRole("button", { name: "Puesto 11, libre" });
    await slot.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Puesto 11" })
    ).toBeVisible();
    const choice = page.getByRole("button", { name: /Suplente Uno/ });
    await choice.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: /Puesto 11,.*Suplente/ })
    ).toBeVisible();
  }
);

test(
  "mobile tap chooses a starter with no drag handles",
  { tag: "@mobile" },
  async ({ page }) => {
    await page.goto("/lineup-drag-fixture");
    await expect(page.locator("[data-lineup-drag='off']")).toBeVisible();
    await expect(page.locator("[data-lineup-draggable]")).toHaveCount(0);
    await page.getByRole("button", { name: "Puesto 11, libre" }).tap();
    await expect(
      page.getByRole("heading", { name: "Puesto 11" })
    ).toBeVisible();
    await page.getByRole("button", { name: /Suplente Uno/ }).tap();
    await expect(
      page.getByRole("button", { name: /Puesto 11,.*Suplente/ })
    ).toBeVisible();
  }
);
