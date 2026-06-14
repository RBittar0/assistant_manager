import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import {
  extractIfoodCustomerNameFromPrompt,
  promptAsksIfoodConfirmOrder,
  promptAsksIfoodPendingOrders,
  promptAsksLatestPendingIfoodOrder,
} from "../utils/ifood-reference.js";

/**
 * Confirmar pedido iFood: ifood.list (PENDING) → ifood.confirm.
 */
export function applyIfoodConfirmPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksIfoodConfirmOrder(userPrompt)) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("ifood.list") || !toolNames.has("ifood.confirm")) {
    return result;
  }

  const customerName = extractIfoodCustomerNameFromPrompt(userPrompt);
  const latestPending = promptAsksLatestPendingIfoodOrder(userPrompt);

  if (!customerName && !latestPending) return result;

  const idBinding = customerName
    ? `{{steps.list-ifood-pending.data.items[?customer.name~=${customerName}].id}}`
    : "{{steps.list-ifood-pending.data.items[0].id}}";

  const listStep: PlanStep = {
    id: "list-ifood-pending",
    toolName: "ifood.list",
    description: "Listar pedidos iFood aguardando confirmação",
    parameters: { limit: 50, __aggregatePendingIfood: true },
    dependsOn: [],
    requiresConfirmation: false,
  };

  const confirmStep: PlanStep = {
    id: "confirm-ifood-order",
    toolName: "ifood.confirm",
    description: customerName
      ? `Confirmar pedido iFood do cliente ${customerName}`
      : "Confirmar o pedido iFood pendente mais recente",
    parameters: {},
    parameterBindings: { id: idBinding },
    dependsOn: ["list-ifood-pending"],
    requiresConfirmation: false,
  };

  const plan: Plan = {
    intent: customerName
      ? `Confirmar pedido iFood de ${customerName}`
      : "Confirmar último pedido iFood pendente",
    steps: [listStep, confirmStep],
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
