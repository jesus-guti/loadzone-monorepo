import { expect, test } from "@playwright/test";

const MINUTES_RE = /\d+'/;
const LINEUP_CHIP_RE = /Puesto 1,.*95'/;
const PDF_PAGE_RE = /\/Type\s*\/Page\b/g;
const PDF_MEDIA_BOX_RE = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g;
const A4_PORTRAIT_POINTS = [595, 842];
const A4_CSS_PIXELS = { width: 794, height: 1123 };

test(
  "prints a match as a one page A4 lineup report",
  { tag: ["@desktop", "@mobile"] },
  async ({ page }, testInfo) => {
    await page.clock.setFixedTime(new Date("2026-12-13T19:00:00"));
    await page.goto("/lineup-print-fixture");

    const navigation = page.getByRole("navigation");
    const calendar = page.getByRole("list", { name: "Semana" });
    const save = page.getByRole("button", { name: "Guardar alineación" });
    const report = page.getByRole("article", {
      name: "Informe de alineación",
    });
    if (testInfo.project.name === "mobile") {
      await expect(navigation).toBeVisible();
    } else {
      await expect(page.getByRole("link", { name: "Sesiones" })).toBeVisible();
    }
    await expect(calendar).toBeVisible();
    await expect(
      page.getByRole("button", { name: LINEUP_CHIP_RE })
    ).toBeVisible();
    await expect(save).toBeVisible();
    await expect(report).toHaveCount(0);

    await page.emulateMedia({ media: "print" });
    await page.setViewportSize(A4_CSS_PIXELS);

    await expect(navigation).toHaveCount(0);
    await expect(calendar).toHaveCount(0);
    await expect(page.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("link")).toHaveCount(0);
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await expect(
      page.getByText(MINUTES_RE).filter({ visible: true })
    ).toHaveCount(0);
    await expect(report).toBeVisible();
    await expect(
      report.getByRole("heading", { name: "Partido vs UD Monteclaro" })
    ).toBeVisible();
    for (const text of [
      "CD Valdeluz · Juvenil A",
      "domingo, 13 de diciembre de 2026, 18:00 · Campo Municipal La Dehesa",
      "Iker Salvatierra",
      "Izan Robledo",
    ]) {
      await expect(report.getByText(text)).toBeVisible();
    }
    await expect(
      report.getByRole("img", { name: "Escudo de CD Valdeluz" })
    ).toBeVisible();

    await page.screenshot({
      fullPage: true,
      path: testInfo.outputPath("proof.png"),
    });
    const pdf = await page.pdf({
      path: testInfo.outputPath("lineup.pdf"),
      preferCSSPageSize: true,
    });
    const source = pdf.toString("latin1");
    expect(source.match(PDF_PAGE_RE)).toHaveLength(1);
    expect(
      [...source.matchAll(PDF_MEDIA_BOX_RE)].map(([, width, height]) => [
        Math.round(Number(width)),
        Math.round(Number(height)),
      ])
    ).toEqual([A4_PORTRAIT_POINTS]);
  }
);
