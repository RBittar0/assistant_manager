import type { ExecutionResult } from "./executor.js";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type { ConsensusResult } from "../safety/consensus-validator.js";
import type { PlanResult } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import {
  formatReservationForUser,
  formatReservationSummary,
  formatReservationsData,
} from "../utils/format-reservation.js";
import { tryBuildClarificationResponse, tryBuildAmbiguousClientSearchResponse, tryBuildRefusalResponse } from "../utils/clarification-response.js";
import { formatAgentContextForPrompt } from "../utils/agent-context.js";
import { tryBuildAnalyticsNoShowResponse } from "../utils/analytics-response.js";
import { tryBuildCouponInstancesResponse, tryBuildReactivationCampaignResponse, tryBuildVipGroupCouponResponse } from "../utils/coupon-response.js";
import { tryBuildClientEmailUpdateResponse, tryBuildTopSpendersNoCouponResponse } from "../utils/client-response.js";
import { tryBuildIfoodConfirmResponse, tryBuildIfoodLastOrderResponse, tryBuildIfoodPendingResponse } from "../utils/ifood-response.js";
import { tryBuildOrdersStatsResponse } from "../utils/order-response.js";
import { tryBuildAvailabilityCheckResponse, tryBuildReservationCreateResponse, tryBuildReservationDateResponse, tryBuildRescheduleFailureResponse, tryBuildRescheduleSuccessResponse, tryBuildStoreReservationsOverviewResponse } from "../utils/reservation-response.js";
import { tryBuildStoreFeaturesResponse } from "../utils/store-response.js";
import { logger } from "../utils/logger.js";

export interface UserResponseInput {
  userPrompt: string;
  analysis: RequestAnalysisResult;
  planResult: PlanResult | null;
  consensus: ConsensusResult | null;
  execution: ExecutionResult[] | null;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

function itemName(item: unknown): string | undefined {
  const record = asRecord(item);
  if (!record) return undefined;
  const nested = asRecord(record.client);
  if (typeof nested?.name === "string") return nested.name;
  if (typeof record.name === "string") return record.name;
  return undefined;
}

function summarizeStep(entry: ExecutionResult): string {
  const { toolName, result } = entry;

  if (!result.success) {
    return `**${toolName}** — falhou: ${result.error ?? "erro desconhecido"}`;
  }

  const data = asRecord(result.data);

  switch (toolName) {
    case "coupons.list": {
      const total = typeof data?.total === "number" ? data.total : asArray(data?.items).length;
      const items = asArray(data?.items);
      const names = items
        .map(itemName)
        .filter((name): name is string => Boolean(name));
      if (names.length === 0) {
        return `Nenhum cupom encontrado.`;
      }
      const inactive = items.filter(
        (item) => asRecord(item)?.status === "inactive",
      );
      if (inactive.length > 0 && inactive.length < items.length) {
        const inactiveNames = inactive
          .map(itemName)
          .filter((name): name is string => Boolean(name));
        return `**${inactiveNames.length}** cupom(ns) inativo(s): ${inactiveNames.join(", ")} (${total} no total).`;
      }
      const preview = names.slice(0, 8).join(", ");
      const suffix = names.length > 8 ? ` (+${names.length - 8} outros)` : "";
      return `**${total}** cupom(ns): ${preview}${suffix}`;
    }

    case "coupons.create": {
      const name = data?.name ?? "cupom";
      const id = data?.id ?? "";
      return `Cupom **${name}** criado${id ? ` (\`${id}\`)` : ""}.`;
    }

    case "coupons.deactivate": {
      const name = data?.name ?? "cupom";
      return `Cupom **${name}** desativado.`;
    }

    case "coupons.assignGroup": {
      const count = data?.createdCount;
      return typeof count === "number"
        ? `Cupom distribuído — **${count}** instância(s) gerada(s).`
        : `Cupom distribuído para o grupo.`;
    }

    case "coupons.instances": {
      const items = asArray(data?.items);
      const clientIds = items
        .map((item) => asRecord(item)?.clientId)
        .filter((id): id is string => typeof id === "string");
      const total =
        typeof data?.total === "number" ? data.total : clientIds.length;
      if (total === 0) return `Nenhuma instância encontrada para o cupom.`;
      return `**${total}** instância(s) do cupom (${clientIds.length} clientId(s) listado(s)).`;
    }

    case "clients.inactive": {
      const total = typeof data?.total === "number" ? data.total : asArray(data?.items).length;
      return `**${total}** cliente(s) inativo(s) encontrado(s).`;
    }

    case "clients.topSpenders": {
      const items = asArray(data?.items);
      const withoutCoupons = items.filter((item) => {
        const record = asRecord(item);
        return record?.couponsUsed === 0;
      });
      const lines = withoutCoupons.map((item) => {
        const record = asRecord(item);
        const client = asRecord(record?.client);
        const name = typeof client?.name === "string" ? client.name : "Cliente";
        const spent = typeof record?.spent === "number" ? record.spent : "?";
        return `${name} (R$${spent})`;
      });
      if (lines.length > 0) {
        return `**${lines.length}** cliente(s) sem uso de cupom: ${lines.join(", ")}.`;
      }
      const total = typeof data?.total === "number" ? data.total : items.length;
      return `**${total}** cliente(s) no ranking de gasto.`;
    }

    case "clients.search": {
      const total = typeof data?.total === "number" ? data.total : asArray(data?.items).length;
      const names = asArray(data?.items)
        .map(itemName)
        .filter((name): name is string => Boolean(name))
        .slice(0, 5);
      const namesPart = names.length > 0 ? `: ${names.join(", ")}` : "";
      const homonym =
        total > 1 ? " (vários homônimos — resultado usa o primeiro)" : "";
      return `**${total}** cliente(s) encontrado(s)${namesPart}${homonym}.`;
    }

    case "clients.list": {
      const total = typeof data?.total === "number" ? data.total : asArray(data?.items).length;
      const names = asArray(data?.items)
        .map(itemName)
        .filter((name): name is string => Boolean(name))
        .slice(0, 5);
      const namesPart = names.length > 0 ? `: ${names.join(", ")}` : "";
      return `**${total}** cliente(s)${namesPart}`;
    }

    case "clients.reservations":
    case "reservations.list": {
      const items = asArray(data?.items);
      const total = typeof data?.total === "number" ? data.total : items.length;
      if (total === 0) return `Nenhuma reserva encontrada.`;
      if (items.length === 1) {
        return `1 reserva: ${formatReservationSummary(items[0])}.`;
      }
      const preview = items
        .slice(0, 3)
        .map((item) => formatReservationSummary(item))
        .join("; ");
      const suffix = items.length > 3 ? ` (+${items.length - 3} outras)` : "";
      return `**${total}** reserva(s): ${preview}${suffix}`;
    }

    case "reservations.reschedule": {
      if (data) {
        return `Reserva remarcada: ${formatReservationForUser(data)}.`;
      }
      return "Reserva remarcada com sucesso.";
    }

    case "reservations.create": {
      if (data) {
        return `Reserva criada: ${formatReservationForUser(data)}.`;
      }
      return "Reserva criada.";
    }

    case "reservations.confirm": {
      const id = data?.id ?? "reserva";
      const status = data?.status ?? "confirmed";
      return `Reserva **${id}** confirmada (status: ${status}).`;
    }

    case "store.get": {
      const name = data?.name;
      return typeof name === "string"
        ? `Dados da loja **${name}**.`
        : `Dados da loja consultados.`;
    }

    default:
      if (typeof data?.total === "number") {
        return `${toolName}: **${data.total}** registro(s).`;
      }
      if (typeof data?.id === "string") {
        return `${toolName}: concluído (\`${data.id}\`).`;
      }
      return `${toolName}: concluído.`;
  }
}

function formatExecutionDetail(entry: ExecutionResult): string {
  if (!entry.result.success) {
    return entry.result.error ?? "erro desconhecido";
  }

  if (
    entry.toolName === "clients.reservations" ||
    entry.toolName === "reservations.list"
  ) {
    return formatReservationsData(entry.result.data);
  }

  return JSON.stringify(entry.result.data);
}

function buildExecutionContext(input: UserResponseInput): string {
  if (!input.execution?.length) return "Nenhum step executado.";

  return input.execution
    .map((entry) => {
      const status = entry.result.success ? "sucesso" : "falha";
      const detail = formatExecutionDetail(entry);
      return `- ${entry.toolName} (${status}):\n${detail}`;
    })
    .join("\n");
}

function buildPlanContext(planResult: PlanResult | null): string {
  if (!planResult?.plan) return "Sem plano.";

  return planResult.plan.steps
    .map(
      (step) =>
        `- ${step.toolName}: ${step.description} | params: ${JSON.stringify(step.parameters)}`,
    )
    .join("\n");
}

function buildUserResponseWithRules(input: UserResponseInput): string {
  const { analysis, planResult, consensus, execution } = input;

  const clarification = tryBuildClarificationResponse(
    analysis,
    planResult,
    input.userPrompt,
  );
  if (clarification) return clarification;

  const refusal = tryBuildRefusalResponse(analysis, planResult, input.userPrompt);
  if (refusal) return refusal;

  if (consensus && !consensus.passed) {
    const reasons = consensus.votes
      .filter((vote) => !vote.aligned)
      .map((vote) => vote.reasoning)
      .join(" ");
    return `Não executei as operações irreversíveis — o consenso não validou o plano.${reasons ? ` ${reasons}` : ""}`;
  }

  if (consensus?.passed && !execution?.length) {
    return "O consenso aprovou o plano, mas a execução não foi realizada.";
  }

  if (!execution?.length) {
    if (planResult?.plan) {
      const steps = planResult.plan.steps
        .map((step) => step.description)
        .join("; ");
      return `Plano pronto (${planResult.plan.steps.length} etapa(s)): ${steps}`;
    }
    return "Nenhuma ação foi executada.";
  }

  const summaries = execution.map(summarizeStep);
  const failures = execution.filter((entry) => !entry.result.success);
  const successes = execution.filter((entry) => entry.result.success);

  if (failures.length === 0) {
    if (summaries.length === 1) {
      return summaries[0]!;
    }
    return ["Pronto! Resumo do que foi feito:", ...summaries.map((s) => `• ${s}`)].join(
      "\n",
    );
  }

  const lines = ["Nem tudo foi concluído:"];

  if (successes.length > 0) {
    lines.push("", "**Concluído:**");
    for (const entry of successes) {
      lines.push(`• ${summarizeStep(entry)}`);
    }
  }

  lines.push("", "**Falhou:**");
  for (const entry of failures) {
    lines.push(`• ${summarizeStep(entry)}`);
  }

  return lines.join("\n");
}

async function buildUserResponseWithLlm(
  input: UserResponseInput,
  llm: OpenRouterClient,
): Promise<string> {
  const prompt = `Você é o Dionísio Assistant. Escreva a resposta final ao operador em português, clara e concisa.

${formatAgentContextForPrompt()}

Pedido do operador:
"${input.userPrompt}"

Intenção detectada: ${input.analysis.intent}
Status análise: ${input.analysis.status}

Plano:
${buildPlanContext(input.planResult)}

${
  input.consensus
    ? `Consenso (ops irreversíveis): ${input.consensus.passed ? "aprovado" : "rejeitado"} (${input.consensus.alignedCount}/${input.consensus.runs})`
    : ""
}

Resultados da execução:
${buildExecutionContext(input)}

Regras:
- Responda em 1–4 frases curtas, ou bullets se houver vários resultados.
- Use apenas dados presentes nos resultados — não invente.
- Datas/horários já vêm formatados (início/término) — use exatamente esses valores, sem placeholders.
- Ao comparar reservas com dias relativos ("quinta-feira"), use a data de referência acima — não invente outra data.
- Se houve falha, diga o que funcionou e o que não funcionou.
- Se precisar de esclarecimento ou pedido foi recusado, pergunte ou explique diretamente.
- Nunca mencione nomes de tools, APIs, catálogos ou detalhes técnicos internos ao operador.
- Se o operador referir algo de mensagens anteriores ("aquela reserva", "o telefone que passei"), lembre que você não tem memória — peça os dados completos nesta mensagem.
- Tom profissional e direto, sem JSON.`;

  const content = await llm.chat([{ role: "user", content: prompt }]);
  return content.trim();
}

export async function buildUserResponse(
  input: UserResponseInput,
  llm?: OpenRouterClient,
): Promise<string> {
  const clarificationResponse = tryBuildClarificationResponse(
    input.analysis,
    input.planResult,
    input.userPrompt,
  );
  if (clarificationResponse) {
    logger.info("Resposta ao usuário gerada (regras — esclarecimento)");
    return clarificationResponse;
  }

  const refusalResponse = tryBuildRefusalResponse(
    input.analysis,
    input.planResult,
    input.userPrompt,
  );
  if (refusalResponse) {
    logger.info("Resposta ao usuário gerada (regras — recusa)");
    return refusalResponse;
  }

  const reactivationResponse = tryBuildReactivationCampaignResponse(
    input.userPrompt,
    input.execution,
  );
  if (reactivationResponse) {
    logger.info("Resposta ao usuário gerada (regras — campanha de reativação)");
    return reactivationResponse;
  }

  const vipCouponResponse = tryBuildVipGroupCouponResponse(
    input.userPrompt,
    input.execution,
  );
  if (vipCouponResponse) {
    logger.info("Resposta ao usuário gerada (regras — cupom grupo VIP)");
    return vipCouponResponse;
  }

  const couponInstancesResponse = tryBuildCouponInstancesResponse(
    input.userPrompt,
    input.execution,
  );
  if (couponInstancesResponse) {
    logger.info("Resposta ao usuário gerada (regras — instâncias de cupom)");
    return couponInstancesResponse;
  }

  const reservationCreateResponse = tryBuildReservationCreateResponse(
    input.execution,
  );
  if (reservationCreateResponse) {
    logger.info("Resposta ao usuário gerada (regras — criação de reserva)");
    return reservationCreateResponse;
  }

  const rescheduleSuccessResponse = tryBuildRescheduleSuccessResponse(
    input.userPrompt,
    input.execution,
  );
  if (rescheduleSuccessResponse) {
    logger.info("Resposta ao usuário gerada (regras — reagendamento)");
    return rescheduleSuccessResponse;
  }

  const rescheduleFailureResponse = tryBuildRescheduleFailureResponse(
    input.userPrompt,
    input.execution,
  );
  if (rescheduleFailureResponse) {
    logger.info("Resposta ao usuário gerada (regras — reagendamento sem reserva)");
    return rescheduleFailureResponse;
  }

  const storeReservationsResponse = tryBuildStoreReservationsOverviewResponse(
    input.userPrompt,
    input.execution,
  );
  if (storeReservationsResponse) {
    logger.info("Resposta ao usuário gerada (regras — visão geral de reservas)");
    return storeReservationsResponse;
  }

  const availabilityCheckResponse = tryBuildAvailabilityCheckResponse(
    input.userPrompt,
    input.execution,
  );
  if (availabilityCheckResponse) {
    logger.info("Resposta ao usuário gerada (regras — disponibilidade de mesa)");
    return availabilityCheckResponse;
  }

  const ordersStatsResponse = tryBuildOrdersStatsResponse(
    input.userPrompt,
    input.execution,
  );
  if (ordersStatsResponse) {
    logger.info("Resposta ao usuário gerada (regras — estatísticas de pedidos)");
    return ordersStatsResponse;
  }

  const ifoodConfirmResponse = tryBuildIfoodConfirmResponse(
    input.userPrompt,
    input.execution,
  );
  if (ifoodConfirmResponse) {
    logger.info("Resposta ao usuário gerada (regras — confirmação iFood)");
    return ifoodConfirmResponse;
  }

  const ifoodPendingResponse = tryBuildIfoodPendingResponse(
    input.userPrompt,
    input.execution,
  );
  if (ifoodPendingResponse) {
    logger.info("Resposta ao usuário gerada (regras — iFood pendentes)");
    return ifoodPendingResponse;
  }

  const ifoodLastOrderResponse = tryBuildIfoodLastOrderResponse(
    input.userPrompt,
    input.execution,
  );
  if (ifoodLastOrderResponse) {
    logger.info("Resposta ao usuário gerada (regras — último pedido iFood)");
    return ifoodLastOrderResponse;
  }

  const storeFeaturesResponse = tryBuildStoreFeaturesResponse(
    input.userPrompt,
    input.execution,
  );
  if (storeFeaturesResponse) {
    logger.info("Resposta ao usuário gerada (regras — funcionalidades da loja)");
    return storeFeaturesResponse;
  }

  const analyticsNoShowResponse = tryBuildAnalyticsNoShowResponse(
    input.userPrompt,
    input.execution,
  );
  if (analyticsNoShowResponse) {
    logger.info("Resposta ao usuário gerada (regras — taxa de no-show)");
    return analyticsNoShowResponse;
  }

  const clientEmailUpdateResponse = tryBuildClientEmailUpdateResponse(
    input.userPrompt,
    input.execution,
  );
  if (clientEmailUpdateResponse) {
    logger.info("Resposta ao usuário gerada (regras — atualização de e-mail)");
    return clientEmailUpdateResponse;
  }

  const topSpendersNoCouponResponse = tryBuildTopSpendersNoCouponResponse(
    input.userPrompt,
    input.execution,
  );
  if (topSpendersNoCouponResponse) {
    logger.info("Resposta ao usuário gerada (regras — top spenders sem cupom)");
    return topSpendersNoCouponResponse;
  }

  const ambiguousClientResponse = tryBuildAmbiguousClientSearchResponse(
    input.userPrompt,
    input.execution,
  );
  if (ambiguousClientResponse) {
    logger.info("Resposta ao usuário gerada (regras — cliente ambíguo)");
    return ambiguousClientResponse;
  }

  const reservationDateResponse = tryBuildReservationDateResponse(
    input.userPrompt,
    input.execution,
  );
  if (reservationDateResponse) {
    logger.info("Resposta ao usuário gerada (regras — data da reserva)");
    return reservationDateResponse;
  }

  if (llm?.isConfigured()) {
    try {
      const message = await buildUserResponseWithLlm(input, llm);
      logger.info("Resposta ao usuário gerada (LLM)");
      return message;
    } catch (error) {
      logger.warn("Resposta LLM falhou, usando regras", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  logger.info("Resposta ao usuário gerada (regras)");
  return buildUserResponseWithRules(input);
}
