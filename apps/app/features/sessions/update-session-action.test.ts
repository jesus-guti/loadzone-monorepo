import { describe, expect, it, vi } from "vitest";
import { updateSession } from "./actions/session-actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({
    club: { id: "club-1" },
    activeTeam: { id: "team-1" },
  }),
}));

const { findFirst, findMany, update } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@repo/database", () => ({
  database: {
    teamSession: { findFirst, findMany, update },
    $transaction: (updates: Promise<unknown>[]) => Promise.all(updates),
  },
}));

const existing = {
  location: "Old pitch",
  notes: "Old notes",
  description: "Old description",
  preReminderMinutes: 30,
  postReminderMinutes: 15,
};
const cleared = {
  location: null,
  notes: null,
  description: null,
  preReminderMinutes: null,
  postReminderMinutes: null,
};
const newText = {
  location: "New pitch",
  notes: "New notes",
  description: "New description",
};

describe.each([
  "instance",
  "futureAndCurrent",
] as const)("updateSession (%s)", (scope) => {
  it.each([
    {
      name: "omitted",
      text: undefined,
      reminders: undefined,
      expected: existing,
    },
    { name: "empty", text: "", reminders: "", expected: cleared },
    { name: "whitespace", text: " \t ", reminders: " \t ", expected: cleared },
    {
      name: "zero",
      text: "0",
      reminders: "0",
      expected: {
        location: "0",
        notes: "0",
        description: "0",
        preReminderMinutes: 0,
        postReminderMinutes: 0,
      },
    },
    {
      name: "populated",
      text: newText,
      reminders: ["45", "20"],
      expected: { ...newText, preReminderMinutes: 45, postReminderMinutes: 20 },
    },
  ])("handles $name fields", async ({ text, reminders, expected }) => {
    const current = {
      id: "current",
      seriesId: "series-1",
      startsAt: new Date("2026-12-10T18:00:00Z"),
    };
    const future = { id: "future", startsAt: new Date("2026-12-17T18:00:00Z") };
    const saved = new Map<string, Record<string, unknown>>([
      ["past", { ...existing }],
      [current.id, { ...existing }],
      [future.id, { ...existing }],
    ]);
    findFirst.mockResolvedValue(current);
    findMany.mockResolvedValue([current, future]);
    update.mockImplementation(async ({ where, data }) => {
      const previous = saved.get(where.id);
      saved.set(where.id, {
        ...previous,
        ...Object.fromEntries(
          Object.entries(data).filter(
            ([key, value]) =>
              Object.hasOwn(existing, key) && value !== undefined
          )
        ),
      });
    });

    const formData = new FormData();
    for (const [key, value] of Object.entries({
      sessionId: current.id,
      title: "Training session",
      type: "TRAINING",
      visibility: "TEAM_PRIVATE",
      startsAt: current.startsAt.toISOString(),
      endsAt: "2026-12-10T19:00:00Z",
      scope,
      location: typeof text === "string" ? text : text?.location,
      notes: typeof text === "string" ? text : text?.notes,
      description: typeof text === "string" ? text : text?.description,
      preReminderMinutes:
        typeof reminders === "string" ? reminders : reminders?.[0],
      postReminderMinutes:
        typeof reminders === "string" ? reminders : reminders?.[1],
    })) {
      if (value !== undefined) {
        formData.set(key, value);
      }
    }

    expect(await updateSession({ success: false }, formData)).toMatchObject({
      success: true,
      sessionId: current.id,
    });
    expect(saved.get("past")).toEqual(existing);
    expect(saved.get(current.id)).toEqual(expected);
    expect(saved.get(future.id)).toEqual(
      scope === "instance" ? existing : expected
    );
  });
});
