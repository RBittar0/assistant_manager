import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import {
  extractClientNameFromPrompt,
  extractMinSpentFromPrompt,
  extractSpendingPeriod,
  promptAsksClientReservations,
  promptAsksConfirmReservation,
  promptAsksTopSpendersWithoutCoupons,
} from "../utils/client-reference.js";
import { resolveRelativeDateFromPrompt } from "../utils/date-context.js";
import { promptAsksCreateReservation, promptAsksRescheduleReservation } from "../utils/reservation-reference.js";

/**
 * Pedidos que combinam gasto mínimo + "nunca usaram cupom" bastam com
 * clients.topSpenders — cada item já traz spent e couponsUsed.
 */
export function applyTopSpendersPlanFromPrompt(
  plan: Plan,
  userPrompt: string,
): Plan {
  if (!promptAsksTopSpendersWithoutCoupons(userPrompt)) {
    return plan;
  }

  const minSpent = extractMinSpentFromPrompt(userPrompt) ?? 500;
  const period = extractSpendingPeriod(userPrompt) ?? "month";

  return {
    ...plan,
    intent: "Listar top spenders que nunca usaram cupom",
    steps: [
      {
        id: "top-spenders",
        toolName: "clients.topSpenders",
        description: `Clientes com gasto > R$${minSpent} — filtrar couponsUsed === 0`,
        parameters: {
          period,
          minSpent,
          limit: 100,
        },
        dependsOn: [],
        requiresConfirmation: false,
      },
    ],
    risks: [],
    confirmationsRequired: [],
  };
}

function pickReservationTool(toolNames: Set<string>): {
  toolName: string;
  bindingKey: string;
} {
  if (toolNames.has("clients.reservations")) {
    return { toolName: "clients.reservations", bindingKey: "id" };
  }
  return { toolName: "reservations.list", bindingKey: "clientId" };
}

/**
 * Confirmar reserva por nome de cliente (+ data relativa opcional):
 * clients.search → reservations.list (filtro date) → reservations.confirm
 */
export function applyConfirmReservationPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksConfirmReservation(userPrompt)) {
    return result;
  }

  const clientName = extractClientNameFromPrompt(userPrompt);
  if (!clientName) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (
    !toolNames.has("clients.search") ||
    !toolNames.has("reservations.confirm")
  ) {
    return result;
  }

  const listTool = toolNames.has("reservations.list")
    ? "reservations.list"
    : toolNames.has("clients.reservations")
      ? "clients.reservations"
      : null;
  if (!listTool) return result;

  const targetDate = resolveRelativeDateFromPrompt(userPrompt);
  const dateLabel = targetDate ?? "qualquer data";

  const listStep: PlanStep =
    listTool === "reservations.list"
      ? {
          id: "list-reservations",
          toolName: "reservations.list",
          description: `Listar reservas de ${clientName} para ${dateLabel}`,
          parameters: targetDate ? { date: targetDate } : {},
          parameterBindings: {
            clientId: "{{steps.find-client.data.items[0].id}}",
          },
          dependsOn: ["find-client"],
          requiresConfirmation: false,
        }
      : {
          id: "list-reservations",
          toolName: "clients.reservations",
          description: `Listar reservas de ${clientName}`,
          parameters: {},
          parameterBindings: {
            id: "{{steps.find-client.data.items[0].id}}",
          },
          dependsOn: ["find-client"],
          requiresConfirmation: false,
        };

  const plan: Plan = {
    intent: `Confirmar reserva de ${clientName}${targetDate ? ` para ${targetDate}` : ""}`,
    steps: [
      {
        id: "find-client",
        toolName: "clients.search",
        description: `Buscar cliente "${clientName}" pelo nome`,
        parameters: { name: clientName },
        dependsOn: [],
        requiresConfirmation: false,
      },
      listStep,
      {
        id: "confirm-reservation",
        toolName: "reservations.confirm",
        description: `Confirmar reserva de ${clientName} para ${dateLabel}`,
        parameters: {},
        parameterBindings: {
          id: "{{steps.list-reservations.data.items[0].id}}",
        },
        dependsOn: ["list-reservations"],
        requiresConfirmation: true,
      },
    ],
    risks: ["reservations.confirm"],
    confirmationsRequired: ["reservations.confirm"],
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
 * Consultas de agendamento/reserva por nome de cliente:
 * clients.search → reservations (operador não tem cli_...).
 */
export function applyClientReservationLookupFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (promptAsksCreateReservation(userPrompt)) {
    return result;
  }

  if (promptAsksRescheduleReservation(userPrompt)) {
    return result;
  }

  if (!promptAsksClientReservations(userPrompt)) {
    return result;
  }

  if (/\bcli_[a-z0-9]+\b/i.test(userPrompt)) {
    return result;
  }

  const clientName = extractClientNameFromPrompt(userPrompt);
  if (!clientName) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("clients.search")) return result;

  const { toolName: reservationTool, bindingKey } = pickReservationTool(toolNames);
  if (!toolNames.has(reservationTool)) return result;

  const alreadyPlanned =
    result.status === "planned" &&
    result.plan?.steps.some((step) => step.toolName === "clients.search");

  if (alreadyPlanned) return result;

  // Sobrescreve needs_clarification do LLM quando o nome do cliente está no pedido
  const plan: Plan = {
    intent: `Consultar agendamentos de ${clientName}`,
    steps: [
      {
        id: "find-client",
        toolName: "clients.search",
        description: `Buscar cliente "${clientName}" pelo nome`,
        parameters: { name: clientName },
        dependsOn: [],
        requiresConfirmation: false,
      },
      {
        id: "list-reservations",
        toolName: reservationTool,
        description: `Listar agendamentos/reservas de ${clientName}`,
        parameters: {},
        parameterBindings: {
          [bindingKey]: "{{steps.find-client.data.items[0].id}}",
        },
        dependsOn: ["find-client"],
        requiresConfirmation: false,
      },
    ],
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
