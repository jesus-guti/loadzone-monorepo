import { metricItem } from "@repo/database/check-in-questionnaire";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  savePostSession,
  savePreSession,
} from "../app/[token]/actions/save-entry";

const stubs = vi.hoisted(() => ({
  transaction: vi.fn(),
  session: vi.fn(),
  upsert: vi.fn(),
  streak: vi.fn(),
  care: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@repo/database", () => ({
  database: {
    player: {
      findUnique: () => ({
        id: "player",
        teamId: "team-a",
        team: { seasons: [{ id: "season" }], club: {} },
      }),
    },
    teamSession: { findUnique: stubs.session },
    questionnaireVersion: { findFirst: () => ({ id: "version" }) },
    dailyEntry: { findUnique: () => ({ questionnaireVersionId: "version" }) },
    $transaction: stubs.transaction,
  },
}));

vi.mock("@repo/database/check-in-questionnaire-store", () => ({
  loadQuestionnaireVersion: () => ({
    id: "version",
    forms: {
      PRE: [{ ...metricItem("soreness"), id: "PRE" }],
      POST: [{ ...metricItem("rpe"), id: "POST" }],
    },
  }),
  versionToDraft: (version: { forms: unknown }) => version.forms,
}));

vi.mock("@repo/database/recompute-player-streak", () => ({
  recomputeAndPersistPlayerStreak: stubs.streak,
}));
vi.mock("@repo/database/care-alerts", () => ({
  evaluateAndEmitCareAlert: stubs.care,
  PLAYER_CARE_CONFIRM_MESSAGE: "Confirmado",
}));

function submit(form: "PRE" | "POST", sessionId?: string) {
  const data = new FormData();
  data.set("form", form);
  data.set("token", "token");
  data.set("date", "2026-08-01");
  data.set("versionId", "version");
  data.set(form === "PRE" ? "answer:soreness" : "answer:rpe", "5");
  if (sessionId) {
    data.set("teamSessionId", sessionId);
  }
  const save = form === "PRE" ? savePreSession : savePostSession;
  return save({ success: false }, data);
}

let answers: Map<string, number>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(vi.fn());
  answers = new Map([
    ["PRE", 2],
    ["POST", 7],
  ]);
  stubs.streak.mockResolvedValue({ currentStreak: 3, restarted: false });
  stubs.care.mockResolvedValue({ careFlagPresent: true });
  stubs.session.mockImplementation(({ where }) =>
    where.id === "session-a" && where.teamId === "team-a"
      ? { id: "session-a" }
      : null
  );
  stubs.upsert.mockResolvedValue({ id: "entry" });
  stubs.transaction.mockImplementation(async (write) => {
    const pending = new Map(answers);
    await write({
      dailyEntry: { upsert: stubs.upsert },
      checkInAnswer: {
        deleteMany: ({ where }: { where: { item: { form: string } } }) =>
          pending.delete(where.item.form),
        createMany: async ({
          data,
        }: {
          data: { itemId: string; value: number }[];
        }) => {
          await stubs.insert();
          for (const answer of data) {
            pending.set(answer.itemId, answer.value);
          }
        },
      },
    });
    answers = pending;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("rolls back a failed replacement and preserves POST answers on PRE retry", async () => {
  stubs.insert.mockRejectedValueOnce(new Error("insert failed"));
  expect(await submit("PRE")).toMatchObject({ success: false });
  expect(Object.fromEntries(answers)).toEqual({ PRE: 2, POST: 7 });
  expect(stubs.streak).not.toHaveBeenCalled();
  expect(stubs.care).not.toHaveBeenCalled();

  expect(await submit("PRE")).toMatchObject({ success: true });
  expect(Object.fromEntries(answers)).toEqual({ PRE: 5, POST: 7 });
});

it("still evaluates care when streak calculation fails after commit", async () => {
  stubs.streak.mockRejectedValueOnce(new Error("streak failed"));
  const result = await submit("PRE");
  expect(result).toMatchObject({
    success: true,
    careConfirm: true,
    physioAlert: true,
  });
  expect(result.currentStreak).toBeUndefined();
  expect(Object.fromEntries(answers)).toEqual({ PRE: 5, POST: 7 });
  expect(stubs.transaction).toHaveBeenCalledTimes(1);
  expect(console.error).toHaveBeenCalledOnce();
});

it("keeps the streak without claiming a care confirmation when care fails", async () => {
  stubs.care.mockRejectedValueOnce(new Error("care failed"));
  const result = await submit("PRE");
  expect(result).toMatchObject({
    success: true,
    currentStreak: 3,
    careConfirm: false,
  });
  expect(result.careConfirmMessage).toBeUndefined();
  expect(Object.fromEntries(answers)).toEqual({ PRE: 5, POST: 7 });
  expect(stubs.transaction).toHaveBeenCalledTimes(1);
  expect(console.error).toHaveBeenCalledOnce();
});

it("accepts a committed POST without wellness metrics when streak calculation fails", async () => {
  stubs.streak.mockRejectedValueOnce(new Error("streak failed"));
  expect(await submit("POST")).toMatchObject({ success: true });
  expect(Object.fromEntries(answers)).toEqual({ PRE: 2, POST: 5 });
  expect(stubs.care).not.toHaveBeenCalled();
});

it.each([
  "PRE",
  "POST",
] as const)("validates the team session for a %s check-in", async (form) => {
  expect(await submit(form, "session-b")).toEqual({
    success: false,
    error: "Sesión no encontrada.",
  });
  expect(stubs.transaction).not.toHaveBeenCalled();
  expect(await submit(form, "session-a")).toMatchObject({ success: true });
  expect(stubs.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      create: expect.objectContaining({ teamSessionId: "session-a" }),
      update: expect.objectContaining({ teamSessionId: "session-a" }),
    })
  );
});
