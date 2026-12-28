import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_WEB_URL: "https://web.example.test" },
}));
vi.mock("@/app/styles.css", () => ({}));
vi.mock("@repo/auth/provider", () => ({ AuthProvider: "div" }));
vi.mock("@repo/design-system", () => ({ DesignSystemProvider: "div" }));
vi.mock("@repo/design-system/lib/fonts", () => ({ fonts: "" }));

const { default: RootLayout } = await import("@/app/layout");

it("asks the browser to send the staff session with the manifest request", () => {
  const page = new DOMParser().parseFromString(
    renderToStaticMarkup(<RootLayout>contenido</RootLayout>),
    "text/html"
  );
  const manifests = [...page.querySelectorAll('link[rel="manifest"]')].map(
    (link) => [link.getAttribute("href"), link.getAttribute("crossorigin")]
  );
  expect(manifests).toEqual([["/manifest.json", "use-credentials"]]);
});
