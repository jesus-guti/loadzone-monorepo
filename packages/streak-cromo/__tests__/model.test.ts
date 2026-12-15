import { describe, expect, it } from "vitest";

import {
  CROMO_CLAIM,
  CROMO_COPY,
  CROMO_SEAL_ARC_TOP,
  CROMO_SHIRT_OVERPRINT_ROTATION_DEG,
  CROMO_SHIRT_SEAL_ROTATION_DEG,
  CROMO_TIER_LABEL,
  CROMO_TIER_SHELL,
  CROMO_TIERS,
  cromoFoilKind,
  cromoMediaUrl,
  cromoMediaVersion,
  cromoSealArcBottom,
  cromoShirtOverprintLabel,
  cromoTeamRankLabel,
  resolveCromoShirtNumber,
  resolveTeamStreakRank,
  streakCountToCromoTier,
} from "../model";

describe("streakCountToCromoTier", () => {
  it("maps Recoverable Streak days onto discrete cromo tiers", () => {
    expect(streakCountToCromoTier(0)).toBe(1);
    expect(streakCountToCromoTier(1)).toBe(1);
    expect(streakCountToCromoTier(2)).toBe(1);
    expect(streakCountToCromoTier(3)).toBe(2);
    expect(streakCountToCromoTier(6)).toBe(2);
    expect(streakCountToCromoTier(7)).toBe(3);
    expect(streakCountToCromoTier(13)).toBe(3);
    expect(streakCountToCromoTier(14)).toBe(4);
    expect(streakCountToCromoTier(29)).toBe(4);
    expect(streakCountToCromoTier(30)).toBe(5);
    expect(streakCountToCromoTier(59)).toBe(5);
    expect(streakCountToCromoTier(60)).toBe(6);
    expect(streakCountToCromoTier(400)).toBe(6);
  });
});

describe("Streak Cromo Spanish copy", () => {
  it("keeps the on-card copy calm and in Spanish", () => {
    expect(CROMO_COPY.streakCalm(3)).toBe("3 días");
    expect(CROMO_COPY.streakCalm(0)).toBe("0 días");
    expect(CROMO_COPY.restart).toBe("Empezamos de nuevo.");
    expect(CROMO_COPY.selectLabel).toBe("Acercar cromo");
  });

  it("uses material tier labels and claim without performance scoring", () => {
    expect(CROMO_TIER_LABEL[1]).toBe("Bronce");
    expect(CROMO_TIER_LABEL[2]).toBe("Plata");
    expect(CROMO_TIER_LABEL[3]).toBe("Oro");
    expect(CROMO_TIER_LABEL[4]).toBe("Platino");
    expect(CROMO_TIER_LABEL[5]).toBe("Esmeralda");
    expect(CROMO_TIER_LABEL[6]).toBe("Diamante");
    expect(CROMO_CLAIM).toBe("Tu constancia fuera del campo");
  });

  it("wires each tier to distinct player-local vivid CSS tokens (not sage brand mix)", () => {
    const tops = CROMO_TIERS.map(
      (tier) => CROMO_TIER_SHELL[tier]["--cromo-top"]
    );
    expect(new Set(tops).size).toBe(CROMO_TIERS.length);
    for (const tier of CROMO_TIERS) {
      expect(CROMO_TIER_SHELL[tier]["--cromo-top"]).toBe(
        `var(--cromo-${tier}-top)`
      );
      expect(CROMO_TIER_SHELL[tier]["--cromo-top"]).not.toContain(
        "var(--brand)"
      );
      expect(CROMO_TIER_SHELL[tier]["--cromo-bottom"]).not.toContain(
        "var(--brand)"
      );
    }
  });

  it("paints each tier on the card article via data-streak-cromo-tier CSS", async () => {
    const { readFile } = await import("node:fs/promises");
    const { fileURLToPath } = await import("node:url");
    const css = await readFile(
      fileURLToPath(new URL("../streak-cromo.css", import.meta.url)),
      "utf8"
    );
    for (const tier of CROMO_TIERS) {
      expect(css).toContain(`[data-streak-cromo-tier="${tier}"]`);
      expect(css).toContain(`--cromo-${tier}-top:`);
    }
    expect(css).toContain("linear-gradient(180deg, var(--cromo-top)");
    expect(css).toContain(".cromo-frame");
    expect(css).toContain(".cromo-shine");
    expect(css).toContain(".cromo-glare");
  });

  it("ships its foil textures instead of reading an app's public folder", async () => {
    const { existsSync } = await import("node:fs");
    const { readFile } = await import("node:fs/promises");
    const { fileURLToPath } = await import("node:url");
    const css = await readFile(
      fileURLToPath(new URL("../streak-cromo.css", import.meta.url)),
      "utf8"
    );
    const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map(
      (match) => match[1]
    );

    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.startsWith("./assets/")).toBe(true);
      expect(
        existsSync(fileURLToPath(new URL(`../${url}`, import.meta.url)))
      ).toBe(true);
    }
  });

  it("maps plate, holo, and spark onto existing CromoTiers", () => {
    expect(cromoFoilKind(1)).toBe("plate");
    expect(cromoFoilKind(2)).toBe("plate");
    expect(cromoFoilKind(3)).toBe("holo");
    expect(cromoFoilKind(4)).toBe("holo");
    expect(cromoFoilKind(5)).toBe("holo");
    expect(cromoFoilKind(6)).toBe("spark");
  });

  it("keeps glow tokens as CSS vars so shells stay whisper-highlight", () => {
    for (const tier of CROMO_TIERS) {
      expect(CROMO_TIER_SHELL[tier]["--cromo-glow"]).toBe(
        `var(--cromo-${tier}-glow)`
      );
    }
  });
});

describe("resolveCromoShirtNumber", () => {
  it("omits the portrait overprint when the Player has no shirt number", () => {
    expect(resolveCromoShirtNumber(null)).toBeNull();
    expect(resolveCromoShirtNumber(undefined)).toBeNull();
  });

  it("uses Player.shirtNumber for the overprint, not streak rank", () => {
    expect(resolveCromoShirtNumber(10)).toBe(10);
    expect(resolveCromoShirtNumber(1)).toBe(1);
  });
});

describe("resolveTeamStreakRank", () => {
  it("gives #1 to the longest Recoverable Streak on the Team", () => {
    expect(
      resolveTeamStreakRank({
        playerStreak: 30,
        teamStreaks: [3, 0, 30, 12],
      })
    ).toEqual({ position: 1, teamSize: 4 });
  });

  it("omits a rank when this Player’s streak is 0", () => {
    expect(
      resolveTeamStreakRank({
        playerStreak: 0,
        teamStreaks: [0, 5],
      })
    ).toEqual({ position: null, teamSize: 2 });
  });

  it("shares the best place on a tie (competition ranking)", () => {
    expect(
      resolveTeamStreakRank({
        playerStreak: 7,
        teamStreaks: [14, 7, 7],
      })
    ).toEqual({ position: 2, teamSize: 3 });
  });
});

describe("cromo shirt seal copy", () => {
  it("labels team rank for assistive tech and keeps circular copy on rank", () => {
    expect(cromoTeamRankLabel(1, 9)).toBe(
      "Puesto 1 de 9 por racha en el equipo"
    );
    expect(cromoShirtOverprintLabel(10)).toBe("Dorsal 10");
    expect(CROMO_SEAL_ARC_TOP).toBe("RACHA DEL EQUIPO");
    expect(cromoSealArcBottom(9)).toBe("DE 9");
    expect(CROMO_SHIRT_SEAL_ROTATION_DEG).toBe(25);
    expect(CROMO_SHIRT_OVERPRINT_ROTATION_DEG).toBe(25);
  });
});

const CROMO_PHOTO_URL_PATTERN = /^\/api\/cromo-media\?kind=photo&v=[0-9a-z]+$/;

describe("cromoMediaUrl", () => {
  const photoRef = "/api/blob?pathname=teams%2Ft%2Fplayers%2Fp%2F1-photo.webp";

  it("builds same-origin proxy URLs without the player token or blob path", () => {
    const url = cromoMediaUrl("photo", photoRef);
    expect(url).toMatch(CROMO_PHOTO_URL_PATTERN);
    expect(url).not.toContain("token=");
    expect(url).not.toContain("teams");
  });

  it("changes the URL when the stored image changes, and only then", () => {
    const nextRef = photoRef.replace("1-photo", "2-photo");
    expect(cromoMediaUrl("photo", photoRef)).toBe(
      cromoMediaUrl("photo", photoRef)
    );
    expect(cromoMediaUrl("photo", nextRef)).not.toBe(
      cromoMediaUrl("photo", photoRef)
    );
    expect(cromoMediaVersion(photoRef)).toBe(cromoMediaVersion(photoRef));
  });
});
