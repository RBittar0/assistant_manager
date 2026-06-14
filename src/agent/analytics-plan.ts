import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import { promptAsksReservationNoShowRate } from "../utils/analytics-reference.js";

/**
 * Taxa de no-show: analytics.reservations.
 */
export function applyAnalyticsNoShowPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksReservationNoShowRate(userPrompt)) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("analytics.reservations")) return result;

  const step: PlanStep = {
    id: "analytics-reservations",
    toolName: "analytics.reservations",
    description: "Consultar métricas de reservas (taxa de no-show)",
    parameters: {},
    dependsOn: [],
    requiresConfirmation: false,
  };

  const plan: Plan = {
    intent: "Consultar taxa de no-show em reservas",
    steps: [step],
    risks: [],
    confirmationsRequired: [],
  };

  return {
    status: "planned",
    intent: plan.intent,
    plan,
    ambiguityReasons: [],
    missingInformation: [],
  };
}
