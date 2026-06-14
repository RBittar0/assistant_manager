import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import {
  extractClientNameFromPrompt,
  extractEmailFromPrompt,
  extractMinSpentFromPrompt,
  extractPhoneFromPrompt,
  extractSpendingPeriod,
  promptAsksClientEmailUpdate,
  promptAsksClientReservations,
  promptAsksConfirmReservation,
  promptAsksTopSpendersWithoutCoupons,
} from "../utils/client-reference.js";
import { resolveRelativeDateFromPrompt } from "../utils/date-context.js";
import {
  promptAsksCancelReservation,
  promptAsksCreateReservation,
  promptAsksRescheduleReservation,
} from "../utils/reservation-reference.js";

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
 * Cancelar reserva por nome: clients.search → clients.reservations → reservations.cancel.
 * Se não houver reserva, o cancel é ignorado na execução (sem chamar a API).
 */
export function applyCancelReservationPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksCancelReservation(userPrompt)) {
    return result;
  }

  const clientName = extractClientNameFromPrompt(userPrompt);
  if (!clientName) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("clients.search")) return result;

  const { toolName: reservationTool } = pickReservationTool(toolNames);
  if (!toolNames.has(reservationTool)) return result;

  const listStep: PlanStep =
    reservationTool === "reservations.list"
      ? {
          id: "list-reservations",
          toolName: "reservations.list",
          description: `Listar reservas de ${clientName}`,
          parameters: {},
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

  const steps: PlanStep[] = [
    {
      id: "find-client",
      toolName: "clients.search",
      description: `Buscar cliente "${clientName}" pelo nome`,
      parameters: { name: clientName },
      dependsOn: [],
      requiresConfirmation: false,
    },
    listStep,
  ];

  const risks: string[] = [];
  const confirmationsRequired: string[] = [];

  if (toolNames.has("reservations.cancel")) {
    steps.push({
      id: "cancel-reservation",
      toolName: "reservations.cancel",
      description: `Cancelar reserva de ${clientName}`,
      parameters: {},
      parameterBindings: {
        id: "{{steps.list-reservations.data.items[0].id}}",
      },
      dependsOn: ["list-reservations"],
      requiresConfirmation: true,
    });
    risks.push("reservations.cancel");
    confirmationsRequired.push("reservations.cancel");
  }

  const plan: Plan = {
    intent: `Cancelar reserva de ${clientName}`,
    steps,
    risks,
    confirmationsRequired,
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

  if (promptAsksCancelReservation(userPrompt)) {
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

  if (result.status === "planned" && result.plan) {
    const hasReservationLookup = result.plan.steps.some(
      (step) =>
        step.toolName === "clients.reservations" ||
        step.toolName === "reservations.list",
    );
    if (hasReservationLookup) return result;

    const searchStep = result.plan.steps.find(
      (step) => step.toolName === "clients.search",
    );
    if (searchStep) {
      const searchStepId = searchStep.id;
      return {
        ...result,
        status: "planned",
        ambiguityReasons: [],
        missingInformation: [],
        plan: {
          ...result.plan,
          steps: [
            ...result.plan.steps,
            {
              id: "list-reservations",
              toolName: reservationTool,
              description: `Listar agendamentos/reservas de ${clientName}`,
              parameters: {},
              parameterBindings: {
                [bindingKey]: `{{steps.${searchStepId}.data.items[0].id}}`,
              },
              dependsOn: [searchStepId],
              requiresConfirmation: false,
            },
          ],
        },
      };
    }
  }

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

/**
 * Atualizar e-mail (ou outro campo) de cliente por telefone/nome:
 * clients.search → clients.update. O operador já autorizou no pedido — não pedir confirmação.
 */
export function applyClientEmailUpdatePlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksClientEmailUpdate(userPrompt)) return result;

  const phone = extractPhoneFromPrompt(userPrompt);
  const clientName = extractClientNameFromPrompt(userPrompt);
  const newEmail = extractEmailFromPrompt(userPrompt);
  if (!newEmail || (!phone && !clientName)) return result;

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("clients.search") || !toolNames.has("clients.update")) {
    return result;
  }

  const searchParameters = phone ? { phone } : { name: clientName! };
  const searchLabel = phone ?? clientName!;

  const plan: Plan = {
    intent: `Atualizar e-mail do cliente (${searchLabel}) para ${newEmail}`,
    steps: [
      {
        id: "find-client",
        toolName: "clients.search",
        description: phone
          ? `Buscar cliente pelo telefone ${phone}`
          : `Buscar cliente "${clientName}"`,
        parameters: searchParameters,
        dependsOn: [],
        requiresConfirmation: false,
      },
      {
        id: "update-client-email",
        toolName: "clients.update",
        description: `Atualizar e-mail para ${newEmail}`,
        parameters: { email: newEmail },
        parameterBindings: {
          id: "{{steps.find-client.data.items[0].id}}",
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
