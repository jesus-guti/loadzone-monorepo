import { createAnalyzeTeamWellness } from "./analyze-team";
import { createDetectAnomalies } from "./detect-anomalies";
import { createPlayerRiskProfile } from "./player-risk";
import type { ToolScope } from "./scope";

export function createTools(scope: ToolScope) {
  return {
    analyzeTeamWellness: createAnalyzeTeamWellness(scope),
    detectAnomalies: createDetectAnomalies(scope),
    getPlayerRiskProfile: createPlayerRiskProfile(scope),
  };
}
