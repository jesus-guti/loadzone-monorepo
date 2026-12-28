import { describe, expect, it } from "vitest";
import {
  type MatchContext,
  matchRecord,
  type SourceRecord,
} from "../match-record.js";

const scope = { source: "fictional-gps-feed", teamId: "team-fictional-a" };
const otherTeam = { ...scope, teamId: "team-fictional-b" };
const otherSource = { ...scope, source: "fictional-video-feed" };

const at = (day: number, time: string) => `2030-03-${day}T${time}:00+01:00`;

type Session = MatchContext["sessions"][number];

const session = (
  id: string,
  startsAt: string,
  endsAt: string,
  change: Partial<Session> = {}
): Session => ({
  id,
  teamId: scope.teamId,
  type: "TRAINING",
  cancelled: false,
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
  opponent: null,
  ...change,
});

const morning = session("s-morning", at(10, "10:00"), at(10, "11:30"));
const midday = session("s-midday", at(10, "12:00"), at(10, "13:30"));

const player = (id: string, name: string, teamId = scope.teamId) => ({
  id,
  teamId,
  name,
});
const alba = player("p-alba", "Alba Inventada");
const bruno = player("p-bruno", "Bruno Ficticio");

const link = (externalId: string, playerId: string, from = scope) => ({
  ...from,
  externalId,
  playerId,
});
const alias = (name: string, playerId: string, from = scope) => ({
  ...from,
  name,
  playerId,
});
const sessionLink = (externalId: string, sessionId: string, from = scope) => ({
  ...from,
  externalId,
  sessionId,
});

const context = (change: Partial<MatchContext> = {}): MatchContext => ({
  team: { id: scope.teamId, timeZone: "Europe/Madrid" },
  season: { startDate: "2029-08-01", endDate: "2030-06-30" },
  sessions: [],
  players: [],
  sessionLinks: [],
  playerLinks: [],
  playerAliases: [],
  ...change,
});

const record = (change: Partial<SourceRecord> = {}): SourceRecord => ({
  source: scope.source,
  id: "activity-fictional-1",
  startsAt: at(10, "10:00"),
  type: null,
  opponent: null,
  players: [],
  ...change,
});

const sessionOf = (
  change: Partial<SourceRecord>,
  given: Partial<MatchContext>
) => matchRecord(record(change), context(given)).session;

const playersOf = (
  players: SourceRecord["players"],
  given: Partial<MatchContext>
) => matchRecord(record({ players }), context(given)).players;

const matched = (sessionId: string) => ({ outcome: "matched", sessionId });
const missing = (reason: string) => ({ outcome: "missing", reason });
const conflict = (reason: string, ...sessionIds: string[]) => ({
  outcome: "conflict",
  reason,
  sessionIds,
});
const incompatible = (...candidates: [string, ...string[]][]) => ({
  outcome: "conflict",
  reason: "no_compatible_session",
  candidates: candidates.map(([sessionId, ...contradictions]) => ({
    sessionId,
    contradictions,
  })),
});

const found = (externalId: string, playerId: string) => ({
  externalId,
  outcome: "matched",
  playerId,
});
const unlinked = (externalId: string, ...suggestedPlayerIds: string[]) => ({
  externalId,
  outcome: "missing",
  reason: "not_linked",
  suggestedPlayerIds,
});
const doubtful = (
  externalId: string,
  reason: string,
  ...playerIds: string[]
) => ({ externalId, outcome: "conflict", reason, playerIds });

describe("matchRecord session", () => {
  it("never reads the matchday in a title", () => {
    const sessions = [
      session("s-j11", at(10, "10:00"), at(10, "12:00"), {
        type: "MATCH",
        opponent: "Union Inventada",
      }),
      session("s-j12", at(17, "10:00"), at(17, "12:00"), {
        type: "MATCH",
        opponent: "Real Ficticia",
      }),
    ];
    const titled = (startsAt: string) => ({
      ...record({ startsAt }),
      title: "Jornada 12 vs Real Ficticia",
    });

    expect(
      matchRecord(titled(at(10, "10:00")), context({ sessions })).session
    ).toEqual(matched("s-j11"));
    expect(
      matchRecord(titled(at(12, "10:00")), context({ sessions })).session
    ).toEqual(missing("no_session_on_date"));
  });

  it.each([
    ["one window", at(10, "10:00"), matched("s-morning")],
    [
      "both windows",
      at(10, "11:15"),
      conflict("several_compatible_sessions", "s-midday", "s-morning"),
    ],
    [
      "neither window",
      at(10, "15:00"),
      incompatible(["s-midday", "time"], ["s-morning", "time"]),
    ],
  ])("decides a double session start inside %s", (_name, startsAt, result) => {
    expect(sessionOf({ startsAt }, { sessions: [morning, midday] })).toEqual(
      result
    );
  });

  it.each([
    [at(10, "09:00"), matched("s-morning")],
    [at(10, "08:59"), incompatible(["s-morning", "time"])],
    [at(10, "11:29"), matched("s-morning")],
    [at(10, "11:30"), incompatible(["s-morning", "time"])],
  ])("applies the time window to a start at %s", (startsAt, result) => {
    expect(sessionOf({ startsAt }, { sessions: [morning] })).toEqual(result);
  });

  it("follows a postponed session to its new date", () => {
    const moved = session("s-derby", at(17, "10:00"), at(17, "12:00"));
    const sessions = [moved];

    expect(sessionOf({ startsAt: at(17, "10:00") }, { sessions })).toEqual(
      matched("s-derby")
    );
    expect(sessionOf({ startsAt: at(10, "10:00") }, { sessions })).toEqual(
      missing("no_session_on_date")
    );
    expect(
      sessionOf(
        { startsAt: at(10, "10:00") },
        {
          sessions,
          sessionLinks: [sessionLink("activity-fictional-1", "s-derby")],
        }
      )
    ).toEqual(matched("s-derby"));
  });

  it("does not replace a cancelled session by its substitute", () => {
    const sessions = [
      session("s-original", at(10, "10:00"), at(10, "12:00"), {
        cancelled: true,
      }),
      session("s-replacement", at(17, "10:00"), at(17, "12:00")),
    ];

    expect(sessionOf({}, { sessions })).toEqual(
      incompatible(["s-original", "cancelled"])
    );
    expect(
      sessionOf(
        { startsAt: at(17, "10:00") },
        {
          sessions,
          sessionLinks: [sessionLink("activity-fictional-1", "s-original")],
        }
      )
    ).toEqual(conflict("linked_session_cancelled", "s-original"));
  });

  it.each([
    ["2030-03-10T01:00:00+01:00", "2030-03-10T02:00:00+01:00"],
    ["2030-03-10T00:15:00+01:00", "2030-03-10T01:30:00+01:00"],
  ])("uses the team's local day for a session at %s", (startsAt, endsAt) => {
    const sessions = [session("s-night", startsAt, endsAt)];

    expect(
      sessionOf({ startsAt: "2030-03-09T23:30:00Z" }, { sessions })
    ).toEqual(matched("s-night"));
  });

  it.each([
    ["2029-07-31T22:30:00Z", "2029-08-01T00:30:00+02:00", matched("s-edge")],
    [
      "2030-06-30T22:30:00Z",
      "2030-07-01T00:30:00+02:00",
      missing("outside_season"),
    ],
  ])("bounds the season by the local day of %s", (startsAt, local, result) => {
    const sessions = [
      session("s-edge", local, local.replace("00:30", "02:00")),
    ];

    expect(sessionOf({ startsAt }, { sessions })).toEqual(result);
  });

  const fixture = (opponent: string | null): Session => ({
    ...morning,
    type: "MATCH",
    opponent,
  });

  it.each([
    ["C.D. VALDEINVENTADO", "Club Deportivo Valdeinventado"],
    ["C.D.VALDEINVENTADO S.A.D.", "Club Deportivo Valdeinventado"],
    ["Club Deportivo Valdeinventado", "CD Valdeinventádo"],
    ["Real Ficticia B", "Real Ficticia"],
    ["Real Ficticia", null],
  ])("accepts the opponent %s for %s", (opponent, planned) => {
    expect(sessionOf({ opponent }, { sessions: [fixture(planned)] })).toEqual(
      matched("s-morning")
    );
  });

  it.each([
    ["Real Ficticia B", "Real Ficticia C"],
    ["Ficticia Sub 19", "Ficticia Sub 17"],
    ["AD", "Real Ficticia"],
    ["Real Ficticia", "AD"],
  ])("tells the opponent %s from %s", (opponent, planned) => {
    expect(sessionOf({ opponent }, { sessions: [fixture(planned)] })).toEqual(
      incompatible(["s-morning", "opponent"])
    );
  });

  it("never gives a training to a record that names an opponent", () => {
    expect(
      sessionOf({ opponent: "Real Ficticia" }, { sessions: [morning] })
    ).toEqual(incompatible(["s-morning", "type"]));
  });

  it("lists every contradiction of every session on the day", () => {
    const sessions = [
      { ...midday, opponent: "Atlético de Ficticia" },
      { ...morning, cancelled: true },
    ];

    expect(
      sessionOf({ type: "MATCH", opponent: "Real Ficticia" }, { sessions })
    ).toEqual(
      incompatible(
        ["s-midday", "type", "time", "opponent"],
        ["s-morning", "cancelled", "type"]
      )
    );
  });

  it("trusts a confirmed link over date, time, type and opponent", () => {
    expect(
      sessionOf(
        { startsAt: at(20, "22:00"), type: "MATCH", opponent: "Real Ficticia" },
        {
          sessions: [{ ...morning, opponent: "Union Inventada" }],
          sessionLinks: [
            sessionLink("activity-fictional-1", "s-morning"),
            sessionLink("activity-fictional-2", "s-morning"),
          ],
        }
      )
    ).toEqual(matched("s-morning"));
  });

  it("keeps a linked record of another season out", () => {
    expect(
      sessionOf(
        { startsAt: "2029-03-10T10:00:00+01:00" },
        {
          sessions: [morning],
          sessionLinks: [sessionLink("activity-fictional-1", "s-morning")],
        }
      )
    ).toEqual(missing("outside_season"));
  });

  it("reports two confirmed links for one record", () => {
    expect(
      sessionOf(
        {},
        {
          sessions: [morning, midday],
          sessionLinks: [
            sessionLink("activity-fictional-1", "s-morning"),
            sessionLink("activity-fictional-1", "s-midday"),
          ],
        }
      )
    ).toEqual(conflict("links_disagree", "s-midday", "s-morning"));
  });

  it.each([
    ["is unknown", "s-gone"],
    ["belongs to another team", "s-foreign"],
    ["is outside the season", "s-old"],
  ])("never searches when the linked session %s", (_name, sessionId) => {
    const sessions = [
      morning,
      { ...morning, id: "s-foreign", teamId: otherTeam.teamId },
      session("s-old", "2029-03-10T10:00:00Z", "2029-03-10T11:00:00Z"),
    ];

    expect(
      sessionOf(
        {},
        {
          sessions,
          sessionLinks: [sessionLink("activity-fictional-1", sessionId)],
        }
      )
    ).toEqual(conflict("linked_session_out_of_scope", sessionId));
  });

  it("does not give away a session linked to another record", () => {
    expect(
      sessionOf(
        {},
        {
          sessions: [morning],
          sessionLinks: [sessionLink("activity-fictional-2", "s-morning")],
        }
      )
    ).toEqual(conflict("session_linked_to_other_record", "s-morning"));
  });
});

describe("matchRecord players", () => {
  const namesakes = [
    player("p-nora-2", "Nora Ficticia"),
    player("p-nora-1", "Nora Ficticia"),
  ];
  const athletes = [
    { externalId: "athlete-1", name: "Nora Ficticia" },
    { externalId: "athlete-2", name: "Nora Ficticia" },
  ];

  it("only suggests players who share a name", () => {
    expect(playersOf(athletes, { players: namesakes })).toEqual([
      unlinked("athlete-1", "p-nora-1", "p-nora-2"),
      unlinked("athlete-2", "p-nora-1", "p-nora-2"),
    ]);
    expect(
      playersOf([{ externalId: "athlete-3", name: "Alba Inventada" }], {
        players: [alba, bruno],
      })
    ).toEqual([unlinked("athlete-3", "p-alba")]);
  });

  it("separates linked namesakes who share a confirmed alias", () => {
    const given = {
      players: namesakes,
      playerLinks: [
        link("athlete-1", "p-nora-1"),
        link("athlete-2", "p-nora-2"),
      ],
      playerAliases: [
        alias("Nora Ficticia", "p-nora-1"),
        alias("Nora Ficticia", "p-nora-2"),
      ],
    };

    expect(playersOf(athletes, given)).toEqual([
      found("athlete-1", "p-nora-1"),
      found("athlete-2", "p-nora-2"),
    ]);
    expect(
      playersOf([{ externalId: "athlete-3", name: "Nora Ficticia" }], given)
    ).toEqual([
      doubtful("athlete-3", "players_disagree", "p-nora-1", "p-nora-2"),
    ]);
  });

  it("does not give a new namesake the alias of the first one", () => {
    const given = {
      players: namesakes,
      playerAliases: [alias("NORA FICTICIA", "p-nora-1")],
    };
    const nora = [{ externalId: "athlete-2", name: "Nora Ficticia" }];

    expect(playersOf(nora, given)).toEqual([
      doubtful("athlete-2", "players_disagree", "p-nora-1", "p-nora-2"),
    ]);
    expect(
      playersOf(nora, {
        ...given,
        playerLinks: [link("athlete-2", "p-nora-1")],
      })
    ).toEqual([found("athlete-2", "p-nora-1")]);
  });

  it.each([
    ["Bruno Ficticio", doubtful("7", "players_disagree", "p-alba", "p-bruno")],
    ["BRUNO", doubtful("7", "players_disagree", "p-alba", "p-bruno")],
    ["ALBA", found("7", "p-alba")],
    ["Chispa", found("7", "p-alba")],
  ])("checks a linked shirt number against the name %s", (name, result) => {
    expect(
      playersOf([{ externalId: "7", name }], {
        players: [alba, bruno],
        playerLinks: [link("7", "p-alba")],
      })
    ).toEqual([result]);
  });

  it("rejects a shirt number reused under another confirmed name", () => {
    expect(
      playersOf([{ externalId: "7", name: "Bruno Ficticio" }], {
        players: [alba, bruno],
        playerLinks: [link("7", "p-alba")],
        playerAliases: [alias("Bruno Ficticio", "p-bruno")],
      })
    ).toEqual([doubtful("7", "players_disagree", "p-alba", "p-bruno")]);
  });

  it("rejects two confirmed links for one shirt number", () => {
    expect(
      playersOf([{ externalId: "7", name: null }], {
        players: [alba, bruno],
        playerLinks: [link("7", "p-bruno"), link("7", "p-alba")],
      })
    ).toEqual([doubtful("7", "players_disagree", "p-alba", "p-bruno")]);
  });

  it.each([
    "  ÁLBA   INVENTADA ",
    "Álba Inventada".normalize("NFD"),
  ])("accepts the confirmed alias written as %j", (name) => {
    expect(
      playersOf([{ externalId: "athlete-1", name }], {
        players: [alba, player("p-vega", "Vega Inventada")],
        playerAliases: [alias("Álba Inventada", "p-alba")],
      })
    ).toEqual([found("athlete-1", "p-alba")]);
  });

  it("keeps accents apart in a confirmed alias", () => {
    expect(
      playersOf([{ externalId: "athlete-1", name: "Alba Inventada" }], {
        players: [alba],
        playerAliases: [alias("Álba Inventada", "p-alba")],
      })
    ).toEqual([unlinked("athlete-1", "p-alba")]);
  });

  it.each([null, "   "])("finds no alias for the name %j", (name) => {
    expect(
      playersOf([{ externalId: "athlete-1", name }], {
        players: [alba],
        playerAliases: [alias(" ", "p-alba")],
      })
    ).toEqual([unlinked("athlete-1")]);
  });

  it("rejects a confirmed player who is not on the team", () => {
    expect(
      playersOf([{ externalId: "athlete-1", name: null }], {
        players: [player("p-gone", "Gema Ficticia", otherTeam.teamId)],
        playerLinks: [link("athlete-1", "p-gone")],
      })
    ).toEqual([doubtful("athlete-1", "player_not_on_team", "p-gone")]);
  });

  it("rejects an alias for a player linked to another id", () => {
    expect(
      playersOf([{ externalId: "9", name: "Alba Inventada" }], {
        players: [alba],
        playerLinks: [link("7", "p-alba")],
        playerAliases: [alias("Alba Inventada", "p-alba")],
      })
    ).toEqual([doubtful("9", "player_linked_to_other_id", "p-alba")]);
  });

  it("assigns nobody when two entries reach one player", () => {
    expect(
      playersOf(
        [
          { externalId: "7", name: null },
          { externalId: "8", name: null },
          { externalId: "9", name: null },
        ],
        {
          players: [alba, bruno],
          playerLinks: [
            link("7", "p-alba"),
            link("8", "p-alba"),
            link("9", "p-bruno"),
          ],
        }
      )
    ).toEqual([
      doubtful("7", "player_matched_twice", "p-alba"),
      doubtful("8", "player_matched_twice", "p-alba"),
      found("9", "p-bruno"),
    ]);
  });

  it("keeps the other decisions when one player is doubtful", () => {
    expect(
      playersOf(
        [
          { externalId: "athlete-1", name: null },
          { externalId: "7", name: null },
          { externalId: "athlete-9", name: "Zoe Desconocida" },
        ],
        {
          players: [alba, bruno],
          playerLinks: [
            link("athlete-1", "p-alba"),
            link("7", "p-alba"),
            link("7", "p-bruno"),
          ],
        }
      )
    ).toEqual([
      found("athlete-1", "p-alba"),
      doubtful("7", "players_disagree", "p-alba", "p-bruno"),
      unlinked("athlete-9"),
    ]);
  });
});

describe("matchRecord boundaries", () => {
  const rows = {
    sessions: [
      morning,
      { ...midday, id: "s-foreign", teamId: otherTeam.teamId },
    ],
    players: [
      alba,
      player("p-foreign", "Alba Inventada", otherTeam.teamId),
      player("p-video", "Vera Ficticia"),
    ],
    sessionLinks: [
      sessionLink("activity-fictional-1", "s-foreign", otherTeam),
      sessionLink("activity-fictional-1", "s-video", otherSource),
    ],
    playerLinks: [
      link("7", "p-foreign", otherTeam),
      link("7", "p-video", otherSource),
    ],
    playerAliases: [
      alias("Alba", "p-alba"),
      alias("Alba", "p-foreign", otherTeam),
      alias("Alba", "p-video", otherSource),
    ],
  };
  const named = { externalId: "7", name: "Alba" };

  it.each([
    [scope, "10:00", "s-morning", "p-alba"],
    [otherTeam, "12:00", "s-foreign", "p-foreign"],
  ])("gives $teamId only its own rows", (from, time, sessionId, playerId) => {
    const result = matchRecord(
      record({ startsAt: at(10, time), players: [named] }),
      context({ ...rows, team: { id: from.teamId, timeZone: "Europe/Madrid" } })
    );

    expect(result).toEqual({
      session: matched(sessionId),
      players: [found("7", playerId)],
    });
  });

  it("reads only the links and aliases of the record's source", () => {
    expect(playersOf([{ externalId: "7", name: null }], rows)).toEqual([
      unlinked("7"),
    ]);
    expect(
      matchRecord(
        record({ source: otherSource.source, players: [named] }),
        context(rows)
      )
    ).toEqual({
      session: conflict("linked_session_out_of_scope", "s-video"),
      players: [found("7", "p-video")],
    });
  });

  it("returns the same result when every context array is reversed", () => {
    const given = context({
      sessions: [morning, midday],
      players: [bruno, alba, player("p-bea", "Bea Ficticio")],
      sessionLinks: [
        sessionLink("activity-fictional-2", "s-morning"),
        sessionLink("activity-fictional-2", "s-midday"),
      ],
      playerLinks: [link("7", "p-bruno"), link("7", "p-alba")],
      playerAliases: [alias("Duo", "p-bruno"), alias("Duo", "p-alba")],
    });
    const reversed = context({
      sessions: [...given.sessions].reverse(),
      players: [...given.players].reverse(),
      sessionLinks: [...given.sessionLinks].reverse(),
      playerLinks: [...given.playerLinks].reverse(),
      playerAliases: [...given.playerAliases].reverse(),
    });
    const players = [
      { externalId: "7", name: null },
      { externalId: "8", name: "Duo" },
      { externalId: "9", name: "Ficticio" },
    ];
    const results = (from: MatchContext) =>
      ["activity-fictional-1", "activity-fictional-2"].map((id) =>
        matchRecord(record({ id, startsAt: at(10, "15:00"), players }), from)
      );
    const decisions = [
      doubtful("7", "players_disagree", "p-alba", "p-bruno"),
      doubtful("8", "players_disagree", "p-alba", "p-bruno"),
      unlinked("9", "p-bea", "p-bruno"),
    ];
    const expected = [
      {
        session: incompatible(["s-midday", "time"], ["s-morning", "time"]),
        players: decisions,
      },
      {
        session: conflict("links_disagree", "s-midday", "s-morning"),
        players: decisions,
      },
    ];

    expect(results(given)).toEqual(expected);
    expect(results(reversed)).toEqual(expected);
  });
});
