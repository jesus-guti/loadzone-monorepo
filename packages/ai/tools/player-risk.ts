import { database } from "@repo/database";
import { tool } from "ai";
import { z } from "zod";
import type { ToolScope } from "./scope";

export function createPlayerRiskProfile({ teamId, seasonId }: ToolScope) {
  return tool({
    description:
      "Get detailed risk profile for a specific player including ACWR trend, training load history, and recovery metrics.",
    inputSchema: z.strictObject({
      player: z.string().describe("The player ID to analyze"),
    }),
    execute: async ({ player }) => {
      if (!seasonId) {
        return { error: "No active season" };
      }

      const profile = await database.player.findUnique({
        where: { id: player, teamId },
        select: {
          name: true,
          status: true,
          currentStreak: true,
          longestStreak: true,
          stats: {
            where: { seasonId },
            orderBy: { date: "desc" },
            take: 28,
            select: {
              date: true,
              srpe: true,
              acwr: true,
              acuteLoad: true,
              chronicLoad: true,
              riskLevel: true,
              tqrAvg7d: true,
              rpeAvg7d: true,
            },
          },
          entries: {
            where: { seasonId },
            orderBy: { date: "desc" },
            take: 14,
            select: {
              date: true,
              recovery: true,
              energy: true,
              soreness: true,
              sleepHours: true,
              sleepQuality: true,
              rpe: true,
              duration: true,
              physioAlert: true,
            },
          },
        },
      });

      if (!profile) {
        return { error: "Player not found" };
      }

      const { stats, entries } = profile;
      const acwrTrend = stats.slice(0, 7).map((s) => ({
        date: s.date,
        acwr: s.acwr ? Number(s.acwr) : null,
        riskLevel: s.riskLevel,
      }));

      const acwrValues = acwrTrend
        .map((s) => s.acwr)
        .filter((v): v is number => v !== null);

      const avgAcwr =
        acwrValues.length > 0
          ? acwrValues.reduce((a, b) => a + b, 0) / acwrValues.length
          : null;

      const sleepData = entries
        .filter((e) => e.sleepHours != null)
        .map((e) => Number(e.sleepHours));

      const avgSleep =
        sleepData.length > 0
          ? sleepData.reduce((a, b) => a + b, 0) / sleepData.length
          : null;

      const sorenessValues = entries
        .map((entry) => entry.soreness)
        .filter((value) => value !== null);

      const highSorenessCount = sorenessValues.filter((v) => v >= 4).length;

      return {
        player: profile.name,
        status: profile.status,
        streak: profile.currentStreak,
        longestStreak: profile.longestStreak,
        currentRiskLevel: stats[0]?.riskLevel ?? "unknown",
        avgAcwr7d: avgAcwr?.toFixed(2) ?? "N/A",
        avgSleep14d: avgSleep?.toFixed(1) ?? "N/A",
        highSorenessCount14d: highSorenessCount,
        physioAlertsRecent: entries.filter((e) => e.physioAlert).length,
        acwrTrend,
        recentEntries: entries.slice(0, 7),
      };
    },
  });
}
