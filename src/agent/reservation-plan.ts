import type { Plan, PlanResult } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import { extractClientNameFromPrompt, promptAsksConfirmReservation } from "../utils/client-reference.js";
import {
  extractTimeFromPrompt,
  extractLocalTimeFromTimestamp,
  extractRescheduleDatesFromPrompt,
  resolveRelativeDateFromPrompt,
  timestampMsFromIsoDateAndTime,
} from "../utils/date-context.js";
import {
  extractAreaIdFromPrompt,
  extractPartySizeFromPrompt,
  promptAsksAvailabilityCheck,
  promptAsksCreateReservation,
  promptAsksRescheduleReservation,
  promptAsksStoreWideReservations,
  promptAsksReservationCapacity,
  promptKeepsOriginalReservationTime,
} from "../utils/reservation-reference.js";
import type { ToolExecutionResult } from "../types/tool.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

/** Reordena items[] para que o próximo agendamento futuro fique em [0]. */
export function pickNextReservationListData(
  data: unknown,
  from: Date = new Date(),
): unknown {
  const record = asRecord(data);
  if (!record || !Array.isArray(record.items)) return data;

  const now = from.getTime();
  const withStart = record.items
    .map((item) => {
      const start = asRecord(asRecord(item)?.duration)?.start;
      return typeof start === "number" ? { item, start } : null;
    })
    .filter((entry): entry is { item: unknown; start: number } => entry !== null);

  const upcoming = withStart
    .filter((entry) => entry.start > now)
    .sort((a, b) => a.start - b.start);

  const picked =
    upcoming.length > 0
      ? upcoming.map((entry) => entry.item)
      : withStart.sort((a, b) => a.start - b.start).map((entry) => entry.item);

  if (picked.length === 0) return data;

  return { ...record, items: picked, total: picked.length };
}

/**
 * Consulta de disponibilidade sem cliente (ex.: "tem mesa na varanda sábado às 20h?").
 * Apenas reservations.availability — não exige clients.search.
 */
export function applyAvailabilityCheckPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksAvailabilityCheck(userPrompt)) {
    return result;
  }

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("reservations.availability")) {
    return result;
  }

  const targetDate = resolveRelativeDateFromPrompt(userPrompt);
  const areaId = extractAreaIdFromPrompt(userPrompt);
  const areaLabel = areaId?.replace(/^area_/, "") ?? "restaurante";

  const plan: Plan = {
    intent: `Consultar disponibilidade de mesa na ${areaLabel}`,
    steps: [
      {
        id: "check-availability",
        toolName: "reservations.availability",
        description: `Consultar disponibilidade de mesas na ${areaLabel}`,
        parameters: targetDate ? { date: targetDate } : {},
        dependsOn: [],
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
    clarificationQuestion: undefined,
  };
}

/**
 * Consulta operacional da casa (ex.: "quantas reservas temos hoje?").
 * Sempre lista reservas; inclui availability quando o pedido cita lugares/capacidade.
 */
export function applyStoreWideReservationsPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksStoreWideReservations(userPrompt)) {
    return result;
  }

  const toolNames = new Set(tools.map((tool) => tool.name));
  const hasList = toolNames.has("reservations.list");
  const hasAvailability = toolNames.has("reservations.availability");

  if (!hasList && !hasAvailability) {
    return result;
  }

  const targetDate = resolveRelativeDateFromPrompt(userPrompt);
  const asksCapacity = promptAsksReservationCapacity(userPrompt);
  const periodLabel = targetDate ?? "o período solicitado";

  const steps: Plan["steps"] = [];

  if (hasList) {
    steps.push({
      id: "list-reservations",
      toolName: "reservations.list",
      description: `Listar reservas para ${periodLabel}`,
      parameters: targetDate ? { date: targetDate } : {},
      dependsOn: [],
      requiresConfirmation: false,
    });
  }

  if (hasAvailability && asksCapacity) {
    steps.push({
      id: "check-availability",
      toolName: "reservations.availability",
      description: `Consultar lugares disponíveis para ${periodLabel}`,
      parameters: targetDate ? { date: targetDate } : {},
      dependsOn: hasList ? ["list-reservations"] : [],
      requiresConfirmation: false,
    });
  }

  if (steps.length === 0) {
    return result;
  }

  const plan: Plan = {
    intent: `Consulta operacional de reservas — ${periodLabel}`,
    steps,
    risks: [],
    confirmationsRequired: [],
  };

  return {
    status: "planned",
    intent: plan.intent,
    plan,
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}

/**
 * Criar reserva/agendamento por nome de cliente:
 * clients.search → reservations.availability → reservations.create
 * Telefone NÃO é necessário — clientId vem do cadastro existente.
 */
export function applyCreateReservationPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksCreateReservation(userPrompt)) {
    return result;
  }

  if (
    result.status === "planned" &&
    result.plan?.steps.some((step) => step.toolName === "clients.create")
  ) {
    return result;
  }

  if (
    /\b(crie|cria|criar|cadastre|cadastrar)\b/i.test(userPrompt) &&
    /\bcliente\b/i.test(userPrompt)
  ) {
    return result;
  }

  const clientName = extractClientNameFromPrompt(userPrompt);
  const adults = extractPartySizeFromPrompt(userPrompt);
  const targetDate = resolveRelativeDateFromPrompt(userPrompt);
  const time = extractTimeFromPrompt(userPrompt);

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("clients.search") || !toolNames.has("reservations.create")) {
    return result;
  }

  const missing: string[] = [];
  if (!clientName) missing.push("nome do cliente");
  if (adults === null) missing.push("número de pessoas");
  if (!targetDate) missing.push("data");
  if (!time) missing.push("horário");

  if (missing.length > 0) {
    return result;
  }

  const areaId = extractAreaIdFromPrompt(userPrompt);
  const hasAvailability = toolNames.has("reservations.availability");

  const plan: Plan = {
    intent: `Criar reserva para ${clientName}`,
    steps: [
      {
        id: "find-client",
        toolName: "clients.search",
        description: `Buscar cliente "${clientName}" pelo nome`,
        parameters: { name: clientName! },
        dependsOn: [],
        requiresConfirmation: false,
      },
      ...(hasAvailability
        ? [
            {
              id: "check-availability",
              toolName: "reservations.availability" as const,
              description: `Verificar disponibilidade em ${targetDate}`,
              parameters: { date: targetDate! },
              dependsOn: ["find-client"],
              requiresConfirmation: false,
            },
          ]
        : []),
      {
        id: "create-reservation",
        toolName: "reservations.create",
        description: `Criar reserva para ${clientName} (${adults} pessoa(s))`,
        parameters: {
          adults: adults!,
          ...(areaId ? { areaId } : {}),
        },
        parameterBindings: {
          clientId: "{{steps.find-client.data.items[0].id}}",
        },
        dependsOn: hasAvailability
          ? ["find-client", "check-availability"]
          : ["find-client"],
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
 * Reagendar reserva por nome + data de origem → data de destino:
 * clients.search → reservations.list (data origem) → availability → reschedule
 */
export function applyRescheduleReservationPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksRescheduleReservation(userPrompt)) {
    return result;
  }

  const clientName = extractClientNameFromPrompt(userPrompt);
  const { sourceDate, targetDate, pickNextSource } =
    extractRescheduleDatesFromPrompt(userPrompt);

  const toolNames = new Set(tools.map((tool) => tool.name));
  const canList =
    toolNames.has("reservations.list") || toolNames.has("clients.reservations");
  if (
    !toolNames.has("clients.search") ||
    !toolNames.has("reservations.reschedule") ||
    !canList
  ) {
    return result;
  }

  if (!clientName || !targetDate || (!sourceDate && !pickNextSource)) {
    return result;
  }

  const hasAvailability = toolNames.has("reservations.availability");
  const listTool =
    pickNextSource && toolNames.has("clients.reservations")
      ? "clients.reservations"
      : "reservations.list";
  const listClientBinding =
    listTool === "clients.reservations" ? "id" : "clientId";
  const sourceLabel = pickNextSource
    ? "próximo agendamento"
    : sourceDate!;
  const shouldConfirm =
    promptAsksConfirmReservation(userPrompt) &&
    toolNames.has("reservations.confirm");

  const plan: Plan = {
    intent: shouldConfirm
      ? `Reagendar e confirmar reserva de ${clientName} para ${targetDate}`
      : `Reagendar reserva de ${clientName} de ${sourceLabel} para ${targetDate}`,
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
        id: "find-reservation",
        toolName: listTool,
        description: pickNextSource
          ? `Listar próximo agendamento de ${clientName}`
          : `Listar reserva de ${clientName} em ${sourceDate}`,
        parameters: {
          ...(sourceDate ? { date: sourceDate } : {}),
          ...(pickNextSource ? { __pickNextReservation: true } : {}),
        },
        parameterBindings: {
          [listClientBinding]: "{{steps.find-client.data.items[0].id}}",
        },
        dependsOn: ["find-client"],
        requiresConfirmation: false,
      },
      ...(hasAvailability
        ? [
            {
              id: "check-availability",
              toolName: "reservations.availability" as const,
              description: `Verificar disponibilidade em ${targetDate}`,
              parameters: { date: targetDate },
              dependsOn: ["find-reservation"],
              requiresConfirmation: false,
            },
          ]
        : []),
      {
        id: "reschedule",
        toolName: "reservations.reschedule",
        description: `Reagendar reserva de ${clientName} para ${targetDate}`,
        parameters: {
          __rescheduleTargetDate: targetDate,
          __rescheduleFromStep: "find-reservation",
        },
        parameterBindings: {
          id: "{{steps.find-reservation.data.items[0].id}}",
        },
        dependsOn: hasAvailability
          ? ["find-reservation", "check-availability"]
          : ["find-reservation"],
        requiresConfirmation: true,
      },
      ...(shouldConfirm
        ? [
            {
              id: "confirm-reservation",
              toolName: "reservations.confirm" as const,
              description: `Confirmar reserva reagendada de ${clientName}`,
              parameters: {},
              parameterBindings: {
                id: "{{steps.reschedule.data.id}}",
              },
              dependsOn: ["reschedule"],
              requiresConfirmation: false,
            },
          ]
        : []),
    ],
    risks: ["reservations.reschedule"],
    confirmationsRequired: ["reservations.reschedule"],
  };

  return {
    status: "planned",
    intent: plan.intent,
    plan,
    ambiguityReasons: [],
    missingInformation: [],
  };
}

/** Calcula novo start para reschedule (mesmo horário da reserva original, nova data). */
export function resolveRescheduleStartParameters(
  parameters: Record<string, unknown>,
  context: Map<string, { stepId: string; result: ToolExecutionResult }>,
  userPrompt?: string,
): Record<string, unknown> {
  const targetDate = parameters.__rescheduleTargetDate;
  const fromStepId = parameters.__rescheduleFromStep;
  if (typeof targetDate !== "string" || typeof fromStepId !== "string") {
    return parameters;
  }

  const step = context.get(fromStepId);
  if (!step?.result.success) return parameters;

  const items = asRecord(step.result.data)?.items;
  const reservation = Array.isArray(items) ? items[0] : undefined;
  const originalStart = asRecord(asRecord(reservation)?.duration)?.start;
  if (typeof originalStart !== "number") return parameters;

  const explicitTime =
    userPrompt && !promptKeepsOriginalReservationTime(userPrompt)
      ? extractTimeFromPrompt(userPrompt)
      : null;
  const { hours, minutes } =
    explicitTime ?? extractLocalTimeFromTimestamp(originalStart);

  const {
    __rescheduleTargetDate: _target,
    __rescheduleFromStep: _from,
    ...rest
  } = parameters;

  return {
    ...rest,
    start: timestampMsFromIsoDateAndTime(targetDate, hours, minutes),
  };
}
