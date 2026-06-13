import type { ExecutionResult } from "../agent/executor.js";
import {
  promptAsksDeliveryOrders,
  promptMentionsYesterday,
} from "./order-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function findOrdersStatsStep(
  execution: ExecutionResult[],
): ExecutionResult | undefined {
  return execution.find(
    (entry) =>
      (entry.toolName === "orders.stats" ||
        entry.toolName === "analytics.orders") &&
      entry.result.success,
  );
}

/** Resposta determinística para estatísticas de pedidos por tipo (delivery, etc.). */
export function tryBuildOrdersStatsResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length) return null;

  const statsStep = findOrdersStatsStep(execution);
  if (!statsStep) return null;

  const data = asRecord(statsStep.result.data);
  if (!data) return null;

  const byType = asRecord(data.byType);
  const periodLabel = promptMentionsYesterday(userPrompt)
    ? "Ontem"
    : "No período consultado";

  if (promptAsksDeliveryOrders(userPrompt)) {
    const deliveryCount =
      typeof byType?.DELIVERY === "number" ? byType.DELIVERY : null;
    if (deliveryCount === null) return null;

    const label =
      deliveryCount === 1 ? "1 pedido de delivery" : `${deliveryCount} pedidos de delivery`;
    return `${periodLabel}, foram registrados ${label}.`;
  }

  if (typeof data.totalOrders === "number") {
    const label =
      data.totalOrders === 1
        ? "1 pedido"
        : `${data.totalOrders} pedidos`;
    return `${periodLabel}, foram registrados ${label}.`;
  }

  return null;
}
