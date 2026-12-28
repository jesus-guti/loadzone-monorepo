import { z } from "zod";

const token = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
const count = z.int().nonnegative();
const header = {
  source: token,
  id: token,
  revision: count,
  startsAt: z.iso.datetime({ offset: true }),
};

const quantity = <Unit extends string>(unit: Unit) =>
  z
    .strictObject({ value: z.number().nonnegative(), unit: z.literal(unit) })
    .nullable();

const eventTime = { minute: count, stoppage: count.nullable() };

const matchSheetSchema = z.strictObject({
  ...header,
  starters: z.array(token).min(1),
  substitutes: z.array(token),
  participation: z
    .discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("complete_events"),
        substitutions: z.array(
          z.strictObject({
            playerOffId: token,
            playerOnId: token,
            ...eventTime,
          })
        ),
        dismissals: z.array(z.strictObject({ playerId: token, ...eventTime })),
      }),
      z.strictObject({
        kind: z.literal("aggregated_minutes"),
        players: z.array(
          z.strictObject({ playerId: token, minutesPlayed: count })
        ),
      }),
    ])
    .nullable(),
});

const metricsSchema = z.strictObject({
  distance: quantity("m"),
  maxSpeed: quantity("km/h"),
  load: quantity("au"),
  recordedTime: quantity("s"),
  speedZones: z
    .array(
      z.strictObject({
        zoneId: token,
        lowerBound: quantity("km/h"),
        upperBound: quantity("km/h"),
        distance: quantity("m"),
      })
    )
    .nullable(),
});

const gpsSessionSchema = z.strictObject({
  ...header,
  athletes: z.array(
    z.strictObject({
      athleteId: token,
      total: metricsSchema.nullable(),
      segments: z.array(
        z.strictObject({ segmentId: token, ...metricsSchema.shape })
      ),
    })
  ),
});

export type MatchSheet = z.infer<typeof matchSheetSchema>;
export type GpsSession = z.infer<typeof gpsSessionSchema>;

export type FieldError = {
  field: string;
  problem:
    | "missing"
    | "invalid"
    | "unknown_unit"
    | "unrecognized_key"
    | "duplicate"
    | "not_on_sheet";
};

export type ParseResult<Data> =
  | { ok: true; data: Data }
  | {
      ok: false;
      record: {
        source: string | null;
        id: string | null;
        revision: number | null;
      };
      errors: FieldError[];
    };

type Entry = [id: string, path: PropertyKey[]];

const fieldError = (
  path: PropertyKey[],
  problem: FieldError["problem"]
): FieldError => ({ field: z.core.toDotPath(path), problem });

const listed = (
  ids: string[],
  path: PropertyKey[],
  ...key: string[]
): Entry[] => ids.map((id, index) => [id, [...path, index, ...key]]);

function duplicates(entries: Entry[]): FieldError[] {
  const seen = new Set<string>();
  return entries.flatMap(([id, path]) => {
    if (seen.has(id)) {
      return [fieldError(path, "duplicate")];
    }
    seen.add(id);
    return [];
  });
}

function playerGroups(participation: MatchSheet["participation"]): Entry[][] {
  if (participation === null) {
    return [];
  }
  if (participation.kind === "aggregated_minutes") {
    const ids = participation.players.map((player) => player.playerId);
    return [listed(ids, ["participation", "players"], "playerId")];
  }
  const substituted = participation.substitutions.map(
    ({ playerOffId, playerOnId }, index): Entry[] => {
      const path = ["participation", "substitutions", index];
      return [
        [playerOffId, [...path, "playerOffId"]],
        [playerOnId, [...path, "playerOnId"]],
      ];
    }
  );
  const dismissed = participation.dismissals.map(({ playerId }) => playerId);
  return [
    ...substituted,
    listed(dismissed, ["participation", "dismissals"], "playerId"),
  ];
}

function checkMatchSheet(sheet: MatchSheet): FieldError[] {
  const roster = [
    ...listed(sheet.starters, ["starters"]),
    ...listed(sheet.substitutes, ["substitutes"]),
  ];
  const onSheet = new Set(roster.map(([id]) => id));
  const groups = playerGroups(sheet.participation);
  return [
    ...duplicates(roster),
    ...groups.flatMap(duplicates),
    ...groups
      .flat()
      .filter(([id]) => !onSheet.has(id))
      .map(([, path]) => fieldError(path, "not_on_sheet")),
  ];
}

function checkZones(
  { speedZones }: z.infer<typeof metricsSchema>,
  metricsPath: PropertyKey[]
): FieldError[] {
  const zones = speedZones ?? [];
  const path = [...metricsPath, "speedZones"];
  const ids = zones.map((zone) => zone.zoneId);
  return [
    ...duplicates(listed(ids, path, "zoneId")),
    ...zones.flatMap(({ lowerBound, upperBound }, index) =>
      lowerBound && upperBound && lowerBound.value >= upperBound.value
        ? [fieldError([...path, index, "upperBound"], "invalid")]
        : []
    ),
  ];
}

function checkGpsSession({ athletes }: GpsSession): FieldError[] {
  const athleteIds = athletes.map((athlete) => athlete.athleteId);
  return [
    ...duplicates(listed(athleteIds, ["athletes"], "athleteId")),
    ...athletes.flatMap(({ total, segments }, athlete) => {
      const path = ["athletes", athlete];
      const segmentIds = segments.map((segment) => segment.segmentId);
      return [
        ...(total ? checkZones(total, [...path, "total"]) : []),
        ...duplicates(listed(segmentIds, [...path, "segments"], "segmentId")),
        ...segments.flatMap((segment, index) =>
          checkZones(segment, [...path, "segments", index])
        ),
      ];
    }),
  ];
}

function problemOf(issue: z.core.$ZodIssue): FieldError["problem"] {
  if (issue.code === "unrecognized_keys") {
    return "unrecognized_key";
  }
  const given =
    issue.code === "invalid_union"
      ? z.object({ kind: z.unknown() }).safeParse(issue.input).data?.kind
      : issue.input;
  if (given === undefined) {
    return "missing";
  }
  return issue.path.at(-1) === "unit" ? "unknown_unit" : "invalid";
}

function recordOf(input: unknown) {
  const source = z.object({ source: header.source }).safeParse(input);
  const id = z.object({ id: header.id }).safeParse(input);
  const revision = z.object({ revision: header.revision }).safeParse(input);
  return {
    source: source.data?.source ?? null,
    id: id.data?.id ?? null,
    revision: revision.data?.revision ?? null,
  };
}

function parseRecord<Data>(
  schema: z.ZodType<Data>,
  check: (data: Data) => FieldError[],
  input: unknown
): ParseResult<Data> {
  const parsed = schema.safeParse(input, { reportInput: true });
  const errors = parsed.success
    ? check(parsed.data)
    : parsed.error.issues.map((issue) =>
        fieldError(issue.path, problemOf(issue))
      );
  return parsed.success && errors.length === 0
    ? { ok: true, data: parsed.data }
    : { ok: false, record: recordOf(input), errors };
}

export const parseMatchSheet = (input: unknown): ParseResult<MatchSheet> =>
  parseRecord(matchSheetSchema, checkMatchSheet, input);

export const parseGpsSession = (input: unknown): ParseResult<GpsSession> =>
  parseRecord(gpsSessionSchema, checkGpsSession, input);
