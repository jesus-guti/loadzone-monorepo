// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SignInCollage } from "./sign-in-collage";

const HIDDEN_FROM_LG_UP = /\bhidden\b.*\blg:block\b/;
const FOCUSABLE = "a, button, input, select, textarea, [tabindex]";

afterEach(cleanup);

describe("SignInCollage", () => {
  it("is hidden from assistive tech and offers nothing to focus", () => {
    const { container } = render(<SignInCollage />);
    const root = container.firstElementChild;

    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.querySelectorAll(FOCUSABLE)).toHaveLength(0);
  });

  it("stays hidden below the lg breakpoint", () => {
    const { container } = render(<SignInCollage />);

    expect(container.firstElementChild?.className).toMatch(HIDDEN_FROM_LG_UP);
  });
});
