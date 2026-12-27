import { asSchema } from "ai";
import { beforeEach, expect, it, vi } from "vitest";
import { createTools } from "../tools";

const { findMany, findUnique } = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@repo/database", () => ({
  database: { player: { findMany, findUnique } },
}));

const players = [
  { id: "player-a", teamId: "team-a", name: "A", stats: [], entries: [] },
  { id: "player-b", teamId: "team-b", name: "B", stats: [], entries: [] },
];

const scope = { teamId: "team-a", seasonId: "season-a" };
const options = { toolCallId: "call", messages: [] };

beforeEach(() => {
  vi.clearAllMocks();
  findMany.mockImplementation(({ where }) =>
    players.filter((player) => player.teamId === where.teamId)
  );
  findUnique.mockImplementation(({ where }) =>
    players.find(
      (player) => player.id === where.id && player.teamId === where.teamId
    )
  );
});

it("uses the current team and season for both team summaries", async () => {
  const { analyzeTeamWellness, detectAnomalies } = createTools(scope);
  const summary = await analyzeTeamWellness.execute?.({}, options);
  expect(summary).toMatchObject({
    totalPlayers: 1,
    players: [{ name: "A" }],
  });
  expect(await detectAnomalies.execute?.({}, options)).toMatchObject({
    totalAnomalies: 0,
  });

  for (const [query] of findMany.mock.calls) {
    expect(query).toMatchObject({
      where: { teamId: "team-a" },
      select: {
        stats: { where: { seasonId: "season-a" } },
        entries: { where: { seasonId: "season-a" } },
      },
    });
  }

  expect(
    (
      await asSchema(analyzeTeamWellness.inputSchema).validate?.({
        teamId: "team-b",
      })
    )?.success
  ).toBe(false);
  expect(
    (
      await asSchema(detectAnomalies.inputSchema).validate?.({
        seasonId: "season-b",
      })
    )?.success
  ).toBe(false);
});

it("resolves player references within the current team and season", async () => {
  const { getPlayerRiskProfile } = createTools(scope);
  expect(
    await getPlayerRiskProfile.execute?.({ player: "player-b" }, options)
  ).toEqual({ error: "Player not found" });
  expect(
    await getPlayerRiskProfile.execute?.({ player: "player-a" }, options)
  ).toMatchObject({ player: "A" });
  expect(findUnique).toHaveBeenLastCalledWith({
    where: { id: "player-a", teamId: "team-a" },
    select: expect.objectContaining({
      stats: expect.objectContaining({ where: { seasonId: "season-a" } }),
      entries: expect.objectContaining({ where: { seasonId: "season-a" } }),
    }),
  });
});

it("keeps wellness lookups idle without a season", async () => {
  const tools = createTools({ ...scope, seasonId: null });
  expect(await tools.analyzeTeamWellness.execute?.({}, options)).toEqual({
    error: "No active season",
  });
  expect(findMany).not.toHaveBeenCalled();
});
