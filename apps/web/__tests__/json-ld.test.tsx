import { JsonLd } from "@repo/seo/json-ld";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

it("round-trips JSON-LD script text with HTML delimiters and line separators", () => {
  const data = {
    "@context": "https://schema.org",
    "@type": "Thing",
    name: "</script><p>A & B</p>\u2028\u2029",
  } as const;
  const html = renderToStaticMarkup(<JsonLd code={data} />);
  const page = new DOMParser().parseFromString(html, "text/html");
  const script = page.querySelector('script[type="application/ld+json"]');
  expect(JSON.parse(script?.textContent ?? "")).toEqual(data);
  expect(page.querySelector("p")).toBeNull();
});
