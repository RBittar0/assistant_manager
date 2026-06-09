import type { Plan } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";

export function createPlan(analysis: RequestAnalysisResult): Plan | null {
  if (analysis.status !== "ready" && analysis.status !== "requires_confirmation") {
    return null;
  }

  const steps = analysis.relevantTools.map((toolName, index) => ({
    id: `step-${index + 1}`,
    toolName,
    description: `Executar ${toolName}`,
    parameters: {},
    dependsOn: index > 0 ? [`step-${index}`] : [],
    requiresConfirmation: analysis.destructiveOperations.includes(toolName),
  }));

  return {
    intent: analysis.intent,
    steps,
    risks: analysis.destructiveOperations,
    confirmationsRequired: analysis.destructiveOperations,
  };
}
