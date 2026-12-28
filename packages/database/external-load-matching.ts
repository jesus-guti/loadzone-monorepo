export function normalizeCatapultName(name: string): string {
  return name.trim().normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
}

export function uniqueCatapultNames(names: Iterable<string>): Set<string> {
  const unique = new Set<string>();
  const seen = new Set<string>();
  for (const name of names) {
    const key = normalizeCatapultName(name);
    if (seen.has(key)) {
      unique.delete(key);
    } else if (key) {
      unique.add(key);
      seen.add(key);
    }
  }
  return unique;
}

type RosterPlayer = { id: string; name: string };

export function suggestCatapultPlayers(
  names: readonly string[],
  roster: readonly RosterPlayer[],
  aliases: ReadonlyMap<string, string>
) {
  const uniqueCsvNames = uniqueCatapultNames(names);
  const uniqueRosterNames = uniqueCatapultNames(roster.map(({ name }) => name));
  const rosterIds = new Set(roster.map(({ id }) => id));
  const rosterByName = new Map(
    roster.map(({ id, name }) => [normalizeCatapultName(name), id])
  );
  return names.map((csvName) => {
    const key = normalizeCatapultName(csvName);
    if (uniqueCsvNames.has(key)) {
      const alias = aliases.get(key);
      if (alias && rosterIds.has(alias)) {
        return {
          csvName,
          status: "confirmed",
          suggestedPlayerId: alias,
        } as const;
      }
      const candidate = rosterByName.get(key);
      if (candidate && uniqueRosterNames.has(key)) {
        return {
          csvName,
          status: "suggested",
          suggestedPlayerId: candidate,
        } as const;
      }
    }
    return { csvName, status: "unresolved", suggestedPlayerId: null } as const;
  });
}
