import type { ExecutionResult } from "../agent/executor.js";
import {
  promptAsksIfoodConfirmOrder,
  promptAsksIfoodLastOrderDetails,
  promptAsksIfoodPendingOrders,
} from "./ifood-reference.js";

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

/** Resposta após confirmação de pedido iFood. */
export function tryBuildIfoodConfirmResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksIfoodConfirmOrder(userPrompt)) {
    return null;
  }

  const confirmStep = execution.find(
    (entry) => entry.toolName === "ifood.confirm" && entry.result.success,
  );
  if (!confirmStep) return null;

  const data = asRecord(confirmStep.result.data);
  const displayId =
    typeof data?.displayId === "string" ? data.displayId : data?.id;
  const customer = asRecord(data?.customer);
  const customerName =
    typeof customer?.name === "string" ? customer.name : "cliente";
  const status = typeof data?.status === "string" ? data.status : "CONFIRMED";

  if (displayId) {
    return `Pedido iFood ${displayId} de ${customerName} confirmado (status ${status}).`;
  }

  return `Pedido iFood de ${customerName} confirmado com sucesso.`;
}

function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatIfoodOrderDetails(data: unknown): string | null {
  const record = asRecord(data);
  if (!record) return null;

  const displayId =
    typeof record.displayId === "string" ? record.displayId : record.id;
  const status = typeof record.status === "string" ? record.status : "—";
  const customer = asRecord(record.customer);
  const customerName =
    typeof customer?.name === "string" ? customer.name : "cliente não informado";
  const totalPrice =
    typeof record.totalPrice === "number"
      ? formatMoney(record.totalPrice)
      : null;

  const dishItems = asArray(record.items)
    .map((item) => {
      const row = asRecord(item);
      if (!row || typeof row.name !== "string") return null;
      const qty = typeof row.quantity === "number" ? row.quantity : 1;
      return `${qty}x ${row.name}`;
    })
    .filter((line): line is string => Boolean(line));

  const lines = [
    `Último pedido iFood (${displayId}): status ${status}, cliente ${customerName}.`,
  ];
  if (dishItems.length > 0) {
    lines.push(`Itens: ${dishItems.join(", ")}.`);
  }
  if (totalPrice) {
    lines.push(`Total: ${totalPrice}.`);
  }
  return lines.join(" ");
}

/** Resposta determinística para detalhes do último pedido iFood. */
export function tryBuildIfoodLastOrderResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksIfoodLastOrderDetails(userPrompt)) {
    return null;
  }

  const getStep = execution.find(
    (entry) => entry.toolName === "ifood.get" && entry.result.success,
  );
  if (getStep) {
    const message = formatIfoodOrderDetails(getStep.result.data);
    if (message) return message;
  }

  const listStep = execution.find(
    (entry) => entry.toolName === "ifood.list" && entry.result.success,
  );
  if (!listStep) return null;

  const data = asRecord(listStep.result.data);
  const items = asArray(data?.items);
  if (items.length === 0) {
    return "Não há pedidos iFood registrados no momento.";
  }

  return formatIfoodOrderDetails(items[0]);
}