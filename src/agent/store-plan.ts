import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import { promptAsksStoreFeatures } from "../utils/store-reference.js";

/**
 * Integrações ativas: store.features.
 */
export function applyStoreFeaturesPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksStoreFeatures(userPrompt)) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("store.features")) return result;

  const step: PlanStep = {
    id: "store-features",
    toolName: "store.features",
    description: "Consultar integrações e funcionalidades ativas da loja",
    parameters: {},
    dependsOn: [],
    requiresConfirmation: false,
  };

  const plan: Plan = {
    intent: "Consultar funcionalidades ativas da loja",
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
