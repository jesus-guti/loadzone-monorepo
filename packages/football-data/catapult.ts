import { parse } from "csv-parse/sync";

const retainedSplits = ["all", "1st.half", "2nd.half"] as const;
type RetainedSplit = (typeof retainedSplits)[number];

export type CatapultRow = {
  date: string;
  sessionTitle: string;
  playerName: string;
  split: RetainedSplit;
  tags: string;
  distanceM: number;
  playerLoad: number;
  hsrM: number;
  zone5M: number;
  accelerationsOver3: number;
  decelerationsOver3: number;
  topSpeedKmh: number;
  recordingSeconds: number;
  otherMetrics: Record<string, string | number | null>;
};

const columns = {
  date: "Date",
  sessionTitle: "Session Title",
  playerName: "Player Name",
  split: "Split Name",
  tags: "Tags",
  distance: "Distance (km)",
  playerLoad: "Player Load",
  speedZone4: "Distance in Speed Zone 4  (km)",
  speedZone5: "Distance in Speed Zone 5  (km)",
  accelerationsZone4: "Accelerations Zone Count: 3 - 4 m/s/s",
  accelerationsZone5: "Accelerations Zone Count: > 4 m/s/s",
  decelerationsZone4: "Deceleration Zone Count: 3 - 4 m/s/s",
  decelerationsZone5: "Deceleration Zone Count: > 4 m/s/s",
  topSpeed: "Top Speed (km/h)",
  duration: "Duration",
} as const;

const mappedColumns = new Set<string>(Object.values(columns));
const requiredColumns = [
  ...mappedColumns,
  "Split Start Time",
  "Split End Time",
];
const heartRateColumn =
  /\bhr\b|heart[\s_-]*rate|hr[\s_-]*(?:load|max|zone)|red[\s_-]*zone/i;
const whitespace = /\s+/g;
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const millisecondsPerDay = 86_400_000;
const excelEpoch = Date.UTC(1899, 11, 31);
const twoDecimalPlaces = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  useGrouping: false,
});

function readCsv(text: string, allowWrappedRows = false): string[][] {
  try {
    return parse(text, {
      bom: true,
      relax_column_count: allowWrappedRows,
      skip_empty_lines: allowWrappedRows,
    });
  } catch {
    throw new Error("Catapult CSV has malformed quoting or rows.");
  }
}

function readNumber(value: string, column: string, integer = false): number {
  const number = Number(value);
  if (
    !(decimal.test(value) && Number.isFinite(number)) ||
    number < 0 ||
    (integer && !Number.isSafeInteger(number))
  ) {
    throw new Error(`Catapult CSV has an invalid number in ${column}.`);
  }
  return number;
}

function readDate(value: string): string {
  const serial = readNumber(value, columns.date, true);
  if (serial < 1 || serial === 60 || serial > 2_958_465) {
    throw new Error("Catapult CSV has an invalid Excel date.");
  }
  const days = serial > 60 ? serial - 1 : serial;
  return new Date(excelEpoch + days * millisecondsPerDay)
    .toISOString()
    .slice(0, 10);
}

function meters(kilometers: number): number {
  const value = kilometers * 1000;
  if (!Number.isFinite(value)) {
    throw new Error("Catapult CSV has an invalid distance.");
  }
  return Number(value.toPrecision(15));
}

function metricValue(value: string): string | number | null {
  if (!value) {
    return null;
  }
  if (!decimal.test(value)) {
    return value;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error("Catapult CSV has an invalid numeric metric.");
  }
  return number;
}

function readMetrics(cells: Record<string, string>, extraColumns: string[]) {
  const speedZone4 = readNumber(cells[columns.speedZone4], columns.speedZone4);
  const speedZone5 = readNumber(cells[columns.speedZone5], columns.speedZone5);
  const count = (column: string) => readNumber(cells[column], column, true);
  return {
    distanceM: meters(readNumber(cells[columns.distance], columns.distance)),
    playerLoad: Number(
      twoDecimalPlaces.format(
        readNumber(cells[columns.playerLoad], columns.playerLoad)
      )
    ),
    hsrM: meters(speedZone4 + speedZone5),
    zone5M: meters(speedZone5),
    accelerationsOver3:
      count(columns.accelerationsZone4) + count(columns.accelerationsZone5),
    decelerationsOver3:
      count(columns.decelerationsZone4) + count(columns.decelerationsZone5),
    topSpeedKmh: Number(
      twoDecimalPlaces.format(
        readNumber(cells[columns.topSpeed], columns.topSpeed)
      )
    ),
    recordingSeconds: count(columns.duration),
    otherMetrics: Object.fromEntries(
      extraColumns.map((column) => [column, metricValue(cells[column])])
    ),
  };
}

function isRetainedSplit(split: string): split is RetainedSplit {
  return retainedSplits.some((retained) => retained === split);
}

export function parseCatapultCsv(text: string): CatapultRow[] {
  const [header, ...records] = readCsv(text, true);
  const columnNames = header?.map((column) =>
    column.trim().replace(whitespace, " ").toLowerCase()
  );
  if (
    !(header && columnNames) ||
    requiredColumns.some((column) => !header.includes(column)) ||
    columnNames.includes("") ||
    new Set(columnNames).size !== header.length
  ) {
    throw new Error("Catapult CSV header is missing or invalid.");
  }
  if (!records.length) {
    throw new Error("Catapult CSV contains no player rows.");
  }
  const extraColumns = header.filter(
    (column) => !(mappedColumns.has(column) || heartRateColumn.test(column))
  );
  const rows: CatapultRow[] = [];
  const playerSplits = new Map<string, Set<string>>();
  let session: { date: string; title: string } | undefined;

  for (const record of records) {
    const decoded = record.length === 1 ? readCsv(record[0]) : [record];
    if (decoded.length !== 1 || decoded[0].length !== header.length) {
      throw new Error("Catapult CSV row does not match the header.");
    }
    const cells = Object.fromEntries(
      header.map((column, index) => [column, decoded[0][index].trim()])
    );
    const date = readDate(cells[columns.date]);
    const sessionTitle = cells[columns.sessionTitle];
    const playerName = cells[columns.playerName];
    const split = cells[columns.split];
    if (!(playerName && sessionTitle)) {
      throw new Error("Catapult CSV row is missing a player or session name.");
    }
    const retained = isRetainedSplit(split);
    if (!retained && split !== "game") {
      throw new Error("Catapult CSV has an invalid split.");
    }
    session ??= { date, title: sessionTitle };
    if (date !== session.date || sessionTitle !== session.title) {
      throw new Error("Catapult CSV contains more than one session.");
    }

    const splits = playerSplits.get(playerName) ?? new Set<string>();
    if (splits.has(split)) {
      throw new Error("Catapult CSV has a duplicate player split.");
    }
    splits.add(split);
    playerSplits.set(playerName, splits);
    if (retained) {
      rows.push({
        date,
        sessionTitle,
        playerName,
        split,
        tags: cells[columns.tags],
        ...readMetrics(cells, extraColumns),
      });
    }
  }

  for (const splits of playerSplits.values()) {
    if (retainedSplits.some((split) => !splits.has(split))) {
      throw new Error("Catapult CSV is missing a required player split.");
    }
  }
  return rows;
}
