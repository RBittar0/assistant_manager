import type { ExecutionResult } from "../agent/executor.js";
import { promptAsksIfoodPendingOrders } from "./ifood-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

function countPendingItems(data: unknown): number | null {
  const record = asRecord(data);
  if (!record) return null;
  const items = asArray(record.items);
  return items.filter((item) => asRecord(item)?.status === "PENDING").length;
}

/** Resposta determinística para pedidos iFood pendentes de confirmação. */
export function tryBuildIfoodPendingResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksIfoodPendingOrders(userPrompt)) return null;

  const listStep = execution.find(
    (entry) => entry.toolName === "ifood.list" && entry.result.success,
  );
  if (!listStep) return null;

  const pendingCount = countPendingItems(listStep.result.data);
  if (pendingCount === null) return null;

  const data = asRecord(listStep.result.data);
  const aggregateCount =
    typeof data?.pendingCount === "number" ? data.pendingCount : pendingCount;

  const label =
    aggregateCount === 1
      ? "1 pedido do iFood aguardando confirmação"
      : `${aggregateCount} pedidos do iFood aguardando confirmação`;
  return `No momento, há ${label}.`;
}