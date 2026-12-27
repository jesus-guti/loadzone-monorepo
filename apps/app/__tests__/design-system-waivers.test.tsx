import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@repo/design-system/components/breadcrumb";
import { ButtonGroup } from "@repo/design-system/components/button-group";
import { ChartStyle } from "@repo/design-system/components/chart";
import { Field, FieldLabel } from "@repo/design-system/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/design-system/components/input-group";
import { InputOTPSeparator } from "@repo/design-system/components/input-otp";
import { ItemGroup } from "@repo/design-system/components/item";
import {
  SidebarProvider,
  SidebarTrigger,
} from "@repo/design-system/components/sidebar";
import { Slider } from "@repo/design-system/components/slider";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("names an input through its label inside a named field group", () => {
  render(
    <Field aria-label="Profile">
      <FieldLabel htmlFor="given-name">First name</FieldLabel>
      <input id="given-name" />
    </Field>
  );
  const field = screen.getByRole("group", { name: "Profile" });
  expect(within(field).getByRole("textbox", { name: "First name" }).id).toBe(
    "given-name"
  );
});

it("focuses the input from the addon and leaves a nested action in control of focus", () => {
  const clear = vi.fn();
  render(
    <InputGroup aria-label="Search">
      <InputGroupInput aria-label="Query" />
      <InputGroupAddon aria-label="Actions">
        <span>Keyword</span>
        <InputGroupButton onClick={clear}>Clear</InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
  const search = within(screen.getByRole("group", { name: "Search" }));
  const input = search.getByRole("textbox", { name: "Query" });
  const addon = search.getByRole("group", { name: "Actions" });
  const clearButton = within(addon).getByRole("button", { name: "Clear" });
  fireEvent.click(within(addon).getByText("Keyword"));
  expect(document.activeElement).toBe(input);
  clearButton.focus();
  fireEvent.click(clearButton);
  expect(clear).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(clearButton);
});

it("exposes button and list groups with their own interactive children", () => {
  render(
    <>
      <ButtonGroup aria-label="View">
        <button type="button">Grid</button>
      </ButtonGroup>
      <ItemGroup aria-label="Results">
        <li>Result A</li>
      </ItemGroup>
    </>
  );
  const view = within(screen.getByRole("group", { name: "View" }));
  const button = view.getByRole("button", { name: "Grid" });
  button.focus();
  expect(document.activeElement).toBe(button);
  const results = within(screen.getByRole("list", { name: "Results" }));
  expect(results.getByRole("listitem").textContent).toBe("Result A");
});

it("exposes the current breadcrumb as text and hides decorative OTP punctuation", () => {
  const { container } = render(
    <>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>Profile</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <InputOTPSeparator />
    </>
  );
  const page = within(screen.getByRole("navigation")).getByText("Profile");
  expect(page.getAttribute("aria-current")).toBe("page");
  expect(page.tabIndex).toBe(-1);
  const separator = container.querySelector(
    '[data-slot="input-otp-separator"]'
  );
  expect(separator?.getAttribute("aria-hidden")).toBe("true");
});

it("keeps the focused thumb at its position when controlled values change", () => {
  const { rerender } = render(<Slider value={[25, 75]} />);
  const [minimum, maximum] = screen.getAllByRole("slider", { hidden: true });
  maximum.focus();
  rerender(<Slider value={[35, 85]} />);
  expect(minimum).toHaveProperty("value", "35");
  expect(maximum).toHaveProperty("value", "85");
  expect(document.activeElement).toBe(maximum);
});

it("persists sidebar state through its keyboard shortcut", () => {
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(
    <SidebarProvider>
      <SidebarTrigger />
    </SidebarProvider>
  );
  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(document.cookie).toContain("sidebar_state=false");
  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(document.cookie).toContain("sidebar_state=true");
});

it("emits independently scoped light and dark chart colors in server markup", () => {
  const markup = renderToStaticMarkup(
    <ChartStyle
      config={{ rpe: { theme: { light: "#123456", dark: "#abcdef" } } }}
      id="chart-rpe"
    />
  );
  expect(markup).toContain("[data-chart=chart-rpe] {\n  --color-rpe: #123456;");
  expect(markup).toContain(
    ".dark [data-chart=chart-rpe] {\n  --color-rpe: #abcdef;"
  );
});
