import { describe, expect, it } from "vitest";
import corrected from "../examples/gps-session.corrected.json" with {
  type: "json",
};
import incomplete from "../examples/gps-session.incomplete.json" with {
  type: "json",
};
import valid from "../examples/gps-session.valid.json" with { type: "json" };
import { parseGpsSession } from "../index.js";

const unmeasured = {
  maxSpeed: null,
  load: null,
  recordedTime: null,
  speedZones: null,
};
const metrics = { distance: null, ...unmeasured };
const athlete = {
  athleteId: "athlete-fictional-01",
  total: metrics,
  segments: [],
};
const session = (...athletes: unknown[]) => ({
  source: "fictional-gps-feed",
  id: "activity-fictional-900",
  revision: 3,
  startsAt: "2030-03-07T10:30:00+01:00",
  athletes,
});
const withTotal = (total: unknown) => session({ ...athlete, total });
const rejected = (field: string, problem: string) => ({
  ok: false,
  record: {
    source: "fictional-gps-feed",
    id: "activity-fictional-900",
    revision: 3,
  },
  errors: [{ field, problem }],
});

const kmh = (value: number) => ({ value, unit: "km/h" });
const zone = (zoneId: string, lower: number, upper: number) => ({
  zoneId,
  lowerBound: kmh(lower),
  upperBound: kmh(upper),
  distance: null,
});
const zoned = (...speedZones: unknown[]) => ({ ...metrics, speedZones });
const segment = (segmentId: string, values = metrics) => ({
  segmentId,
  ...values,
});

describe("parseGpsSession", () => {
  it.each([
    valid,
    incomplete,
    corrected,
  ])("accepts example $id revision $revision unchanged", (example) => {
    expect(parseGpsSession(example)).toEqual({ ok: true, data: example });
  });

  it("keeps the activity identity and raises the revision on correction", () => {
    expect(parseGpsSession(incomplete)).toMatchObject({
      data: {
        source: "fictional-gps-feed",
        id: "activity-fictional-002",
        revision: 1,
      },
    });
    expect(parseGpsSession(corrected)).toMatchObject({
      data: {
        source: "fictional-gps-feed",
        id: "activity-fictional-002",
        revision: 2,
      },
    });
  });

  it("tells zero, null, an omitted key, and an unknown unit apart", () => {
    const distance = (value: unknown) =>
      parseGpsSession(withTotal({ ...unmeasured, distance: value }));

    expect(distance({ value: 0, unit: "m" })).toMatchObject({
      ok: true,
      data: { athletes: [{ total: { distance: { value: 0, unit: "m" } } }] },
    });
    expect(distance(null)).toMatchObject({
      ok: true,
      data: { athletes: [{ total: { distance: null } }] },
    });
    expect(parseGpsSession(withTotal(unmeasured))).toEqual(
      rejected("athletes[0].total.distance", "missing")
    );
    expect(distance({ value: 0, unit: "yd" })).toEqual(
      rejected("athletes[0].total.distance.unit", "unknown_unit")
    );
    expect(distance({ value: 0 })).toEqual(
      rejected("athletes[0].total.distance.unit", "missing")
    );
  });

  it("names the field and record for an invalid athlete metric", () => {
    const load = { value: -1, unit: "au" };
    expect(parseGpsSession(withTotal({ ...metrics, load }))).toEqual(
      rejected("athletes[0].total.load.value", "invalid")
    );
  });

  it.each([
    ["heartRate", 187],
    ["positions", [[41.387, 2.17]]],
    ["notes", "limped off"],
    ["playerName", "Jane Fictional"],
  ])("rejects the metric key %s without echoing it", (key, value) => {
    expect(parseGpsSession(withTotal({ ...metrics, [key]: value }))).toEqual(
      rejected("athletes[0].total", "unrecognized_key")
    );
  });

  it.each([
    [
      "a repeated athlete",
      session(athlete, athlete),
      "athletes[1].athleteId",
      "duplicate",
    ],
    [
      "a repeated segment",
      session({ ...athlete, segments: [segment("s1"), segment("s1")] }),
      "athletes[0].segments[1].segmentId",
      "duplicate",
    ],
    [
      "a repeated total zone",
      withTotal(zoned(zone("z1", 0, 10), zone("z1", 10, 20))),
      "athletes[0].total.speedZones[1].zoneId",
      "duplicate",
    ],
    [
      "a repeated segment zone",
      session({
        ...athlete,
        segments: [
          {
            segmentId: "s1",
            ...zoned(zone("z1", 0, 10), zone("z1", 10, 20)),
          },
        ],
      }),
      "athletes[0].segments[0].speedZones[1].zoneId",
      "duplicate",
    ],
    [
      "equal zone bounds",
      withTotal(zoned(zone("z1", 10, 10))),
      "athletes[0].total.speedZones[0].upperBound",
      "invalid",
    ],
    [
      "reversed zone bounds",
      withTotal(zoned(zone("z1", 20, 10))),
      "athletes[0].total.speedZones[0].upperBound",
      "invalid",
    ],
  ])("rejects %s", (_name, input, field, problem) => {
    expect(parseGpsSession(input)).toEqual(rejected(field, problem));
  });
});
