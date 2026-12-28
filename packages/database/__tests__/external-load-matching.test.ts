import { parseCatapultCsv } from "@repo/football-data/catapult";
import { expect, it } from "vitest";
import { catapultCsv } from "../../football-data/__tests__/catapult-fixture";
import { suggestCatapultPlayers } from "../external-load-matching";

it("only suggests normalized names and reuses confirmed roster aliases", () => {
  const names = parseCatapultCsv(catapultCsv)
    .filter(({ split }) => split === "all")
    .map(({ playerName }) => playerName);
  const roster = names.map((name, i) => ({ id: String(i), name }));
  roster[0].name = "  LÚMA faBLE ";
  roster[1].name = "Quartz Tavi";
  const suggestions = suggestCatapultPlayers(names, roster, new Map());
  expect(suggestions).toHaveLength(12);
  expect(suggestions[0]).toEqual({
    csvName: "Luma Fable",
    status: "suggested",
    suggestedPlayerId: "0",
  });
  expect(suggestions[1].status).toBe("unresolved");
  expect(
    suggestions.filter(({ status }) => status === "suggested")
  ).toHaveLength(11);
  const confirmed = suggestCatapultPlayers(
    names,
    roster,
    new Map([["TAVI QUARTZ", "1"]])
  );
  expect(confirmed[1]).toEqual({
    csvName: "Tavi Quartz",
    status: "confirmed",
    suggestedPlayerId: "1",
  });
});

it("leaves ambiguous CSV labels, namesakes and inactive aliases unresolved", () => {
  const names = ["Luma Fable", "Lúma Fable", "Tavi Quartz", "Orin Fern"];
  const roster = [
    { id: "luma", name: "Luma Fable" },
    { id: "tavi-a", name: "Tavi Quartz" },
    { id: "tavi-b", name: "Taví Quartz" },
  ];
  const aliases = new Map([
    ["LUMA FABLE", "luma"],
    ["ORIN FERN", "outside-the-roster"],
  ]);
  expect(suggestCatapultPlayers(names, roster, aliases)).toEqual(
    names.map((csvName) => ({
      csvName,
      status: "unresolved",
      suggestedPlayerId: null,
    }))
  );
});
