import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { UIMessage } from "ai";
import { afterEach, expect, it, vi } from "vitest";
import { AnalysisChat } from "./analysis-chat";

vi.mock("@repo/ai/components/message", () => ({
  Message: ({ data }: { data: UIMessage }) => (
    <p>
      {data.parts
        .map((part) => (part.type === "text" ? part.text : ""))
        .join("")}
    </p>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const prompt = "¿Cómo está el equipo hoy?";
const chatResponse = [
  'data: {"type":"start","messageId":"reply"}',
  'data: {"type":"text-start","id":"text"}',
  'data: {"type":"text-delta","id":"text","delta":"El equipo está bien."}',
  'data: {"type":"text-end","id":"text"}',
  'data: {"type":"finish"}',
  "data: [DONE]",
  "",
].join("\n\n");

it.each([
  "rejected request",
  "server failure",
])("retries a %s without duplicating the submitted prompt", async (failure) => {
  const fetchChat = vi.fn<typeof fetch>();
  if (failure === "rejected request") {
    fetchChat.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  } else {
    fetchChat.mockResolvedValueOnce(
      new Response("Chat is unavailable", { status: 500 })
    );
  }
  fetchChat.mockResolvedValueOnce(new Response(chatResponse));
  vi.stubGlobal("fetch", fetchChat);
  render(<AnalysisChat />);
  const input = screen.getByRole("textbox");
  const isTyped = failure === "rejected request";
  const draft = isTyped ? prompt : "Borrador sin enviar";
  fireEvent.change(input, { target: { value: draft } });
  if (isTyped) {
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
  } else {
    fireEvent.click(screen.getByRole("button", { name: prompt }));
  }
  expect(await screen.findAllByRole("alert")).toHaveLength(1);
  expect(input.hasAttribute("disabled")).toBe(false);
  expect(screen.getAllByText(prompt)).toHaveLength(1);
  expect(input).toHaveProperty("value", draft);
  if (isTyped) {
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
  } else {
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  }
  expect(await screen.findByText("El equipo está bien.")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(input).toHaveProperty("value", isTyped ? "" : draft);
  expect(screen.getAllByText(prompt)).toHaveLength(1);
  expect(fetchChat).toHaveBeenCalledTimes(2);
  expect(
    JSON.parse(String(fetchChat.mock.calls[1]?.[1]?.body)).messages
  ).toHaveLength(1);
});

it("scrolls to the end of the conversation when streamed text arrives", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(chatResponse)));
  const { container } = render(<AnalysisChat />);
  const conversation = container.querySelector(".overflow-y-auto");
  if (!(conversation instanceof HTMLElement)) {
    throw new Error("Missing conversation scroller");
  }
  vi.spyOn(conversation, "scrollHeight", "get").mockImplementation(() =>
    conversation.textContent?.includes("El equipo está bien.") ? 320 : 100
  );
  fireEvent.click(screen.getByRole("button", { name: prompt }));
  await screen.findByText("El equipo está bien.");
  expect(conversation.scrollTop).toBe(320);
});
