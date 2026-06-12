import type { ExecutionResult } from "../agent/executor.js";
import {
  extractInactiveDaysFromPrompt,
  promptAsksReactivationCampaign,
} from "../utils/coupon-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

/** Resposta determinística para campanha de reativação. */
export function tryBuildReactivationCampaignResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksReactivationCampaign(userPrompt)) {
    return null;
  }

  const inactiveStep = execution.find(
    (entry) =>
      entry.toolName === "clients.inactive" && entry.result.success,
  );
  const createStep = execution.find(
    (entry) => entry.toolName === "coupons.create" && entry.result.success,
  );

  if (!inactiveStep && !createStep) return null;

  const days = extractInactiveDaysFromPrompt(userPrompt) ?? 60;
  const inactiveTotal =
    asRecord(inactiveStep?.result.data)?.total ??
    asArray(asRecord(inactiveStep?.result.data)?.items).length;
  const couponName = asRecord(createStep?.result.data)?.name;

  const limitation =
    "Não consigo atribuir o cupom automaticamente a esses clientes inativos — as tools disponíveis não permitem gerar instâncias por lista filtrada de inativos (coupons.assignGroup só distribui por grupo pré-cadastrado, não pela consulta clients.inactive).";

  if (createStep?.result.success && inactiveStep?.result.success) {
    return [
      `Encontrei **${inactiveTotal}** cliente(s) inativo(s) há ${days} dias.`,
      `Cupom **${couponName}** criado com sucesso.`,
      limitation,
    ].join(" ");
  }

  if (createStep?.result.success) {
    return [
      `Cupom **${couponName}** criado.`,
      limitation,
    ].join(" ");
  }

  if (inactiveStep?.result.success) {
    return [
      `Encontrei **${inactiveTotal}** cliente(s) inativo(s) há ${days} dias,`,
      `mas não foi possível criar o cupom.`,
      limitation,
    ].join(" ");
  }

  return null;
}
