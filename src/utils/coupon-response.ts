import type { ExecutionResult } from "../agent/executor.js";
import {
  extractCouponNameFromPrompt,
  extractInactiveDaysFromPrompt,
  promptAsksClientsWithCoupon,
  promptAsksCouponInstances,
  promptAsksReactivationCampaign,
  promptAsksVipGroupCouponDistribution,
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

  const groupStep = execution.find(
    (entry) =>
      entry.toolName === "clients.createGroup" && entry.result.success,
  );
  const createStep = execution.find(
    (entry) => entry.toolName === "coupons.create" && entry.result.success,
  );
  const assignStep = execution.find(
    (entry) => entry.toolName === "coupons.assignGroup",
  );

  if (!groupStep && !createStep) return null;

  const days = extractInactiveDaysFromPrompt(userPrompt) ?? 60;
  const memberCount = asRecord(groupStep?.result.data)?.memberCount;
  const groupName = asRecord(groupStep?.result.data)?.name ?? "grupo de inativos";
  const couponName = asRecord(createStep?.result.data)?.name;

  if (assignStep?.result.success) {
    const createdCount = asRecord(assignStep.result.data)?.createdCount;
    const countLabel =
      typeof createdCount === "number"
        ? String(createdCount)
        : typeof memberCount === "number"
          ? String(memberCount)
          : "vários";

    return [
      `Campanha de reativação concluída.`,
      `Grupo **${groupName}** criado com regra de inativos há ${days} dias${typeof memberCount === "number" ? ` (${memberCount} cliente(s))` : ""}.`,
      `Cupom **${couponName}** criado e distribuído para **${countLabel}** cliente(s).`,
    ].join(" ");
  }

  if (createStep?.result.success && assignStep && !assignStep.result.success) {
    return [
      `Grupo **${groupName}** e cupom **${couponName}** criados,`,
      `mas a distribuição falhou: ${assignStep.result.error ?? "erro desconhecido"}.`,
    ].join(" ");
  }

  if (createStep?.result.success) {
    return [
      `Grupo **${groupName}** criado e cupom **${couponName}** criado,`,
      `mas a distribuição não foi executada.`,
    ].join(" ");
  }

  if (groupStep?.result.success) {
    return [
      `Grupo **${groupName}** criado${typeof memberCount === "number" ? ` com ${memberCount} cliente(s)` : ""},`,
      `mas não foi possível criar o cupom.`,
    ].join(" ");
  }

  return null;
}

/** Resposta determinística para cupom criado e distribuído a grupo existente. */
export function tryBuildVipGroupCouponResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksVipGroupCouponDistribution(userPrompt)) {
    return null;
  }

  const groupsStep = execution.find(
    (entry) =>
      entry.toolName === "clients.listGroups" && entry.result.success,
  );
  const createStep = execution.find(
    (entry) => entry.toolName === "coupons.create" && entry.result.success,
  );
  const assignStep = execution.find(
    (entry) => entry.toolName === "coupons.assignGroup",
  );

  if (!createStep) return null;

  const couponName =
    asRecord(createStep.result.data)?.name ??
    extractCouponNameFromPrompt(userPrompt) ??
    "cupom";
  const benefit = asRecord(createStep.result.data)?.benefit;
  const discount =
    asRecord(benefit)?.text ?? "desconto";

  if (assignStep?.result.success) {
    const createdCount = asRecord(assignStep.result.data)?.createdCount;
    const vipGroup = asArray(asRecord(groupsStep?.result.data)?.items).find(
      (item) => asRecord(item)?.name === "VIP",
    );
    const memberCount = asRecord(vipGroup)?.memberCount;
    const countLabel =
      typeof createdCount === "number"
        ? String(createdCount)
        : typeof memberCount === "number"
          ? String(memberCount)
          : "vários";

    return [
      `Cupom **${couponName}** (${discount}) criado com sucesso`,
      `e distribuído para **${countLabel}** cliente(s) do grupo VIP.`,
    ].join(" ");
  }

  if (createStep.result.success && assignStep && !assignStep.result.success) {
    return [
      `Cupom **${couponName}** (${discount}) criado,`,
      `mas a distribuição para o grupo VIP falhou: ${assignStep.result.error ?? "erro desconhecido"}.`,
    ].join(" ");
  }

  return null;
}

function clientNameById(
  clients: unknown[],
  clientId: string,
): string | undefined {
  for (const raw of clients) {
    const record = asRecord(raw);
    if (record?.id === clientId && typeof record.name === "string") {
      return record.name;
    }
  }
  return undefined;
}

/** Resposta determinística para instâncias / clientes com cupom. */
export function tryBuildCouponInstancesResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length) return null;
  if (!promptAsksCouponInstances(userPrompt) && !promptAsksClientsWithCoupon(userPrompt)) {
    return null;
  }

  const listStep = execution.find(
    (entry) => entry.toolName === "coupons.list" && entry.result.success,
  );
  const instancesStep = execution.find(
    (entry) => entry.toolName === "coupons.instances",
  );
  const clientsStep = execution.find(
    (entry) => entry.toolName === "clients.list" && entry.result.success,
  );

  if (!instancesStep?.result.success) return null;

  const couponName =
    extractCouponNameFromPrompt(userPrompt) ??
    asArray(asRecord(listStep?.result.data)?.items)
      .map((item) => asRecord(item)?.name)
      .find((name): name is string => typeof name === "string");

  const instances = asArray(asRecord(instancesStep.result.data)?.items);
  const total =
    asRecord(instancesStep.result.data)?.total ?? instances.length;

  if (total === 0) {
    return `Nenhuma instância encontrada para o cupom${couponName ? ` **${couponName}**` : ""}.`;
  }

  const clients = asArray(asRecord(clientsStep?.result.data)?.items);
  const lines = instances.map((raw) => {
    const instance = asRecord(raw);
    const code = instance?.code ?? instance?.id ?? "?";
    const clientId = instance?.clientId;
    const name =
      typeof clientId === "string"
        ? clientNameById(clients, clientId) ?? clientId
        : "sem cliente";
    return `- **${name}** (código: ${code})`;
  });

  if (promptAsksClientsWithCoupon(userPrompt)) {
    return [
      `**${total}** cliente(s) com o cupom${couponName ? ` **${couponName}**` : ""}:`,
      ...lines.slice(0, 20),
      ...(lines.length > 20 ? [`... e mais ${lines.length - 20}`] : []),
    ].join("\n");
  }

  return [
    `**${total}** instância(s) do cupom${couponName ? ` **${couponName}**` : ""}:`,
    ...lines.slice(0, 20),
    ...(lines.length > 20 ? [`... e mais ${lines.length - 20}`] : []),
  ].join("\n");
}
