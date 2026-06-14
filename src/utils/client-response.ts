import type { ExecutionResult } from "../agent/executor.js";
import {
  extractEmailFromPrompt,
  extractMinSpentFromPrompt,
  promptAsksClientEmailUpdate,
  promptAsksTopSpendersWithoutCoupons,
} from "./client-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

interface TopSpenderRow {
  name: string;
  spent: number;
  phone?: string;
}

function parseTopSpenderNoCouponRows(data: unknown): TopSpenderRow[] {
  const rows: TopSpenderRow[] = [];

  for (const item of asArray(asRecord(data)?.items)) {
    const record = asRecord(item);
    if (record?.couponsUsed !== 0) continue;
    const client = asRecord(record.client);
    const name = typeof client?.name === "string" ? client.name : null;
    const spent = typeof record.spent === "number" ? record.spent : null;
    if (!name || spent === null) continue;
    const phone = typeof client?.phone === "string" ? client.phone : undefined;
    rows.push({ name, spent, phone });
  }

  return rows;
}

/** Resposta determinística para top spenders que nunca usaram cupom. */
export function tryBuildTopSpendersNoCouponResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksTopSpendersWithoutCoupons(userPrompt)) {
    return null;
  }

  const topSpendersStep = execution.find(
    (entry) => entry.toolName === "clients.topSpenders" && entry.result.success,
  );
  if (!topSpendersStep) return null;

  const minSpent = extractMinSpentFromPrompt(userPrompt) ?? 500;
  const rows = parseTopSpenderNoCouponRows(topSpendersStep.result.data);

  if (rows.length === 0) {
    return `Não há clientes que gastaram mais de R$${minSpent} no último mês e nunca usaram cupom.`;
  }

  const lines = rows.map((row, index) => {
    const phonePart = row.phone ? ` - Telefone: ${row.phone}` : "";
    return `${index + 1}. ${row.name} - R$${row.spent}${phonePart}`;
  });

  return [
    `Os clientes que gastaram mais de R$${minSpent} no último mês e nunca usaram cupom são:`,
    "",
    ...lines,
    "",
    `Total de clientes: ${rows.length}.`,
  ].join("\n");
}

/** Resposta determinística após atualização de e-mail do cliente. */
export function tryBuildClientEmailUpdateResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksClientEmailUpdate(userPrompt)) {
    return null;
  }

  const updateStep = execution.find(
    (entry) => entry.toolName === "clients.update" && entry.result.success,
  );
  if (!updateStep) return null;

  const newEmail = extractEmailFromPrompt(userPrompt);
  const data = asRecord(updateStep.result.data);
  const name = typeof data?.name === "string" ? data.name : "cliente";

  if (newEmail) {
    return `O e-mail de ${name} foi atualizado para ${newEmail}.`;
  }

  return `Os dados de ${name} foram atualizados com sucesso.`;
}
