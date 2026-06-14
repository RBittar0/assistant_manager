import { normalizeStepParameters } from "./plan-parameters.js";
import { pickNextReservationListData } from "./reservation-plan.js";
import { resolveStepParameters } from "./parameter-resolver.js";
import type { Plan } from "../types/plan.js";
import type { ToolExecutionResult } from "../types/tool.js";
import type { ToolRegistry } from "../tools/registry.js";
import { logger } from "../utils/logger.js";
import { promptAsksConfirmReservation } from "../utils/client-reference.js";
import { promptAsksIfoodConfirmOrder, promptAsksIfoodPendingOrders } from "../utils/ifood-reference.js";
import { promptAsksCancelReservation, promptAsksRescheduleReservation } from "../utils/reservation-reference.js";

export interface ExecutionResult {
  stepId: string;
  toolName: string;
  result: ToolExecutionResult;
}

const RESCHEDULE_DOWNSTREAM_TOOLS = new Set([
  "reservations.availability",
  "reservations.reschedule",
  "reservations.confirm",
]);

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

function reservationLookupReturnedEmpty(
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
): boolean {
  for (const entry of context.values()) {
    if (
      entry.result.success &&
      (entry.stepId === "find-reservation" ||
        entry.toolName === "reservations.list" ||
        entry.toolName === "clients.reservations")
    ) {
      const items = asArray(asRecord(entry.result.data)?.items);
      if (items.length === 0) return true;
    }
  }
  return false;
}

function shouldSkipRescheduleDownstream(
  step: Plan["steps"][number],
  userPrompt: string | undefined,
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
): boolean {
  if (!userPrompt || !promptAsksRescheduleReservation(userPrompt)) return false;
  if (!RESCHEDULE_DOWNSTREAM_TOOLS.has(step.toolName)) return false;
  return reservationLookupReturnedEmpty(context);
}

function shouldSkipCancelDownstream(
  step: Plan["steps"][number],
  userPrompt: string | undefined,
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
): boolean {
  if (!userPrompt || !promptAsksCancelReservation(userPrompt)) return false;
  if (step.toolName !== "reservations.cancel") return false;
  if (clientSearchReturnedAmbiguous(context)) return true;
  return reservationLookupReturnedEmpty(context);
}

function clientSearchReturnedAmbiguous(
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
): boolean {
  for (const entry of context.values()) {
    if (
      entry.result.success &&
      (entry.stepId === "find-client" || entry.toolName === "clients.search")
    ) {
      const data = asRecord(entry.result.data);
      const total = data?.total;
      if (typeof total === "number" && total > 1) return true;
      const items = asArray(data?.items);
      if (items.length > 1) return true;
    }
  }
  return false;
}

function shouldSkipConfirmDownstream(
  step: Plan["steps"][number],
  userPrompt: string | undefined,
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
): boolean {
  if (!userPrompt || !promptAsksConfirmReservation(userPrompt)) return false;
  if (step.toolName !== "reservations.confirm") return false;
  if (clientSearchReturnedAmbiguous(context)) return true;
  return reservationLookupReturnedEmpty(context);
}

function shouldSkipAmbiguousClientMutation(
  step: Plan["steps"][number],
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
): boolean {
  if (
    step.toolName !== "clients.update" &&
    step.toolName !== "reservations.create"
  ) {
    return false;
  }
  return clientSearchReturnedAmbiguous(context);
}

async function aggregatePendingIfoodOrders(
  registry: ToolRegistry,
): Promise<{ pendingCount: number; items: unknown[] } | null> {
  const tool = registry.getByName("ifood.list");
  if (!tool) return null;

  const pendingItems: unknown[] = [];
  let offset = 0;
  let total = 0;

  while (true) {
    const page = await tool.execute({ limit: 50, offset });
    if (!page.success) return null;

    const data = asRecord(page.data);
    total = typeof data?.total === "number" ? data.total : 0;
    const items = asArray(data?.items);
    for (const item of items) {
      if (asRecord(item)?.status === "PENDING") pendingItems.push(item);
    }
    offset += items.length;
    if (offset >= total || items.length === 0) break;
  }

  return { pendingCount: pendingItems.length, items: pendingItems };
}

export async function executePlan(
  plan: Plan,
  registry: ToolRegistry,
  confirmed = false,
  userPrompt?: string,
): Promise<ExecutionResult[]> {
  const results: ExecutionResult[] = [];
  const context = new Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >();

  const completed = new Set<string>();

  while (completed.size < plan.steps.length) {
    const readySteps = plan.steps.filter(
      (step) =>
        !completed.has(step.id) &&
        step.dependsOn.every((dependency) => completed.has(dependency)),
    );

    if (readySteps.length === 0) {
      logger.error("Deadlock no plano — dependências não satisfeitas", {
        completed: [...completed],
      });
      break;
    }

    for (const step of readySteps) {
      const result = await executeStep(step, registry, context, confirmed, userPrompt);
      context.set(step.id, {
        stepId: step.id,
        toolName: step.toolName,
        result: result.result,
      });
      completed.add(step.id);

      if (result.result.skipped === true) {
        continue;
      }

      results.push(result);
    }
  }

  return results;
}

async function executeStep(
  step: Plan["steps"][number],
  registry: ToolRegistry,
  context: Map<
    string,
    { stepId: string; toolName: string; result: ToolExecutionResult }
  >,
  confirmed: boolean,
  userPrompt?: string,
): Promise<ExecutionResult> {
  const tool = registry.getByName(step.toolName);
  const isDestructive = tool?.metadata.destructive === true;

  if (isDestructive && !confirmed) {
    logger.warn("Step destrutivo pendente de confirmação", {
      stepId: step.id,
      toolName: step.toolName,
    });
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: "Operação destrutiva não aprovada pelo consenso.",
      },
    };
  }

  if (shouldSkipRescheduleDownstream(step, userPrompt, context)) {
    logger.info("Step ignorado — nenhuma reserva na data de origem", {
      stepId: step.id,
      toolName: step.toolName,
    });
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: "Ignorado: nenhuma reserva encontrada para reagendar.",
        skipped: true,
      },
    };
  }

  if (shouldSkipCancelDownstream(step, userPrompt, context)) {
    logger.info("Step ignorado — nenhuma reserva para cancelar", {
      stepId: step.id,
      toolName: step.toolName,
    });
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: "Ignorado: nenhuma reserva encontrada para cancelar.",
        skipped: true,
      },
    };
  }

  if (shouldSkipConfirmDownstream(step, userPrompt, context)) {
    logger.info("Step ignorado — confirmação sem reserva identificada", {
      stepId: step.id,
      toolName: step.toolName,
    });
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: "Ignorado: nenhuma reserva identificada para confirmar.",
        skipped: true,
      },
    };
  }

  if (shouldSkipAmbiguousClientMutation(step, context)) {
    logger.info("Step ignorado — cliente ambíguo na busca", {
      stepId: step.id,
      toolName: step.toolName,
    });
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: "Ignorado: múltiplos clientes encontrados — precisa de esclarecimento.",
        skipped: true,
      },
    };
  }

  for (const dependency of step.dependsOn) {
    const dep = context.get(dependency);
    if (!dep?.result.success) {
      return {
        stepId: step.id,
        toolName: step.toolName,
        result: {
          success: false,
          error: `Dependência "${dependency}" falhou ou não foi executada.`,
        },
      };
    }
  }

  if (!tool) {
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: `Tool não encontrada: ${step.toolName}`,
      },
    };
  }

  const resolvedParameters = normalizeStepParameters(
    step.toolName,
    resolveStepParameters(
      step.parameters,
      step.parameterBindings,
      context,
    ),
    userPrompt,
    context,
  );

  const unresolvedBindings = resolvedParameters.__unresolvedBindings;
  if (Array.isArray(unresolvedBindings) && unresolvedBindings.length > 0) {
    delete resolvedParameters.__unresolvedBindings;
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: `Parâmetro(s) não resolvido(s) a partir de steps anteriores: ${unresolvedBindings.join(", ")}.`,
      },
    };
  }

  const parsed = tool.inputSchema.safeParse(resolvedParameters);
  if (!parsed.success) {
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: parsed.error.message,
      },
    };
  }

  logger.info("Executando tool", {
    stepId: step.id,
    toolName: step.toolName,
    dependsOn: step.dependsOn,
    description: step.description,
  });

  const result = await tool.execute(parsed.data);

  if (
    step.parameters.__aggregatePendingIfood === true &&
    result.success &&
    userPrompt &&
    (promptAsksIfoodPendingOrders(userPrompt) ||
      promptAsksIfoodConfirmOrder(userPrompt))
  ) {
    const aggregated = await aggregatePendingIfoodOrders(registry);
    if (aggregated) {
      return {
        stepId: step.id,
        toolName: step.toolName,
        result: {
          ...result,
          data: {
            total: aggregated.pendingCount,
            items: aggregated.items,
            pendingCount: aggregated.pendingCount,
          },
        },
      };
    }
  }

  if (step.parameters.__pickNextReservation === true && result.success) {
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        ...result,
        data: pickNextReservationListData(result.data),
      },
    };
  }

  return { stepId: step.id, toolName: step.toolName, result };
}
