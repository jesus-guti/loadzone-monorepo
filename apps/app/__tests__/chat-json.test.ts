import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";

const { streamText } = vi.hoisted(() => ({ streamText: vi.fn() }));

vi.mock("@repo/ai", () => ({ streamText }));
vi.mock("@repo/ai/lib/models", () => ({ models: { chat: "test-model" } }));
vi.mock("@repo/ai/tools", () => ({
  analyzeTeamWellness: {},
  detectAnomalies: {},
  getPlayerRiskProfile: {},
}));
vi.mock("@repo/database", () => ({
  database: {
    team: { findUnique: async () => ({ id: "team-1", name: "Team" }) },
  },
}));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({ activeTeam: { id: "team-1" } }),
}));

function request(body: string) {
  return new Request("http://localhost/api/chat", { method: "POST", body });
}

describe("POST /api/chat JSON boundary", () => {
  beforeEach(() => {
    streamText.mockReset().mockReturnValue({
      toUIMessageStreamResponse: () => new Response("mock stream"),
    });
  });

  it.each([
    ["malformed JSON", "{"],
    ["missing messages", "{}"],
    [
      "invalid message part",
      '{"messages":[{"id":"1","role":"user","parts":[{"type":"text","text":1}]}]}',
    ],
  ])("returns 400 for %s without starting the model", async (_, body) => {
    const response = await POST(request(body));
    expect(response.status).toBe(400);
    expect(streamText).not.toHaveBeenCalled();
  });

  it("streams a valid chat request", async () => {
    const response = await POST(
      request(
        JSON.stringify({
          messages: [
            { id: "1", role: "user", parts: [{ type: "text", text: "Hola" }] },
          ],
        })
      )
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("mock stream");
    expect(streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [{ role: "user", content: [{ type: "text", text: "Hola" }] }],
      })
    );
  });
});
