import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../app/webhooks/payments/route";

const constructEvent = vi.hoisted(() => vi.fn());
vi.mock("@repo/payments", () => ({ stripe: { webhooks: { constructEvent } } }));
vi.mock("next/headers", () => ({
  headers: () => new Headers({ "stripe-signature": "test-signature" }),
}));
vi.mock("@/env", () => ({ env: { STRIPE_WEBHOOK_SECRET: "test-secret" } }));

afterEach(() => {
  vi.restoreAllMocks();
});

it("returns a fixed response when processing fails", async () => {
  const log = vi.spyOn(console, "error").mockReturnValue(undefined);
  const error = Object.assign(new Error("Webhook processing failed"), {
    header: "test-signature",
    payload: "test-payload",
  });
  constructEvent.mockImplementationOnce(() => {
    throw error;
  });

  const response = await POST(
    new Request("http://localhost/webhooks/payments", { method: "POST" })
  );

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    message: "No se pudo procesar el evento de pago.",
    ok: false,
  });
  expect(log).toHaveBeenCalledExactlyOnceWith(
    "Stripe webhook error:",
    error.stack
  );
});
