import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import { promptAsksIfoodPendingOrders } from "../utils/ifood-reference.js";

/**
 * Pedidos iFood pendentes: ifood.list (status PENDING).
 */
export function applyIfoodPendingPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksIfoodPendingOrders(userPrompt)) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("ifood.list")) return result;

  const step: PlanStep = {
    id: "list-ifood-pending",
    toolName: "ifood.list",
    description: "Listar pedidos iFood aguardando confirmação",
    parameters: { limit: 50, __aggregatePendingIfood: true },
    dependsOn: [],
    requiresConfirmation: false,
  };

  const plan: Plan = {
    intent: "Consultar pedidos iFood pendentes de confirmação",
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
