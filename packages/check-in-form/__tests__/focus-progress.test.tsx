// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { FocusProgress } from "../focus-progress";

afterEach(cleanup);

it("updates the active progress dot in place and leaves the caption exposed", () => {
  const { container, rerender } = render(
    <FocusProgress current={0} label="1 de 3" total={3} />
  );
  const dots = container.querySelectorAll('[aria-hidden="true"] > span');
  expect(dots).toHaveLength(3);
  expect(dots[0].classList.contains("scale-125")).toBe(true);
  rerender(<FocusProgress current={1} label="2 de 3" total={3} />);
  expect(screen.getByText("2 de 3").closest("[aria-hidden]")).toBeNull();
  expect(container.querySelectorAll('[aria-hidden="true"] > span')[1]).toBe(
    dots[1]
  );
  expect(dots[1].classList.contains("scale-125")).toBe(true);
});
