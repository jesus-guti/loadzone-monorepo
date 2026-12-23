import { expect, it, vi } from "vitest";
import { getTeamWellnessWorkspaceData } from "@/lib/team-wellness";

vi.mock("@repo/storage/shared", () => ({ resolveStorageUrl: () => null }));
vi.mock("@repo/database", () => ({
  database: {
    team: {
      findUnique: async () => ({
        id: "team",
        timezone: "UTC",
        seasons: [{ id: "season" }],
        checkInQuestionnaire: { liveVersionId: "new" },
      }),
    },
    injury: { findMany: async () => [] },
    player: {
      findMany: async () => [
        {
          id: "player",
          stats: [],
          entries: [
            {
              date: new Date("2026-09-10"),
              questionnaireVersionId: "original",
              answers: [
                { itemId: "before", value: 0 },
                { itemId: "after", value: 3 },
                { itemId: "choice", value: "a" },
                { itemId: "flag", value: false },
              ],
            },
          ],
        },
      ],
    },
    questionnaireVersion: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === "original"
          ? {
              id: "original",
              items: [
                {
                  id: "before",
                  form: "PRE",
                  questionKey: "q_pain",
                  type: "NUMBER",
                  label: "Dolor",
                },
                {
                  id: "choice",
                  form: "PRE",
                  questionKey: "q_mood",
                  type: "SINGLE_SELECT",
                  label: "Estado",
                  options: [{ value: "a", label: "Bien" }],
                },
                {
                  id: "flag",
                  form: "PRE",
                  questionKey: "q_rest",
                  type: "BOOLEAN",
                  label: "Descanso",
                },
                {
                  id: "after",
                  form: "POST",
                  questionKey: "q_pain",
                  type: "NUMBER",
                  label: "Dolor",
                },
              ],
            }
          : null,
    },
  },
}));

it("uses the submitted version and keeps separate pre and post answers", async () => {
  const data = await getTeamWellnessWorkspaceData(
    "team",
    "season",
    new Date(2026, 8, 10)
  );
  expect(data?.columns.map((column) => column.label)).toEqual([
    "Dolor",
    "Estado",
    "Descanso",
    "Dolor",
  ]);
  expect(data?.players[0]?.entries[0]?.answers).toEqual({
    "PRE:q_pain": 0,
    "PRE:q_mood": "Bien",
    "PRE:q_rest": false,
    "POST:q_pain": 3,
  });
});
