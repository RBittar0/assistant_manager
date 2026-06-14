import type { ExecutionResult } from "../agent/executor.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import type { PlanResult } from "../types/plan.js";
import { extractClientNameFromPrompt } from "./client-reference.js";
import { NO_MEMORY_OPERATOR_REMINDER } from "./agent-context.js";
import { extractClientNameFromPrompt } from "./client-reference.js";
import { toOperatorRefusalMessage } from "./operator-refusal.js";

const FIELD_LABELS: Record<string, string> = {
  phone: "número de telefone",
  telefone: "número de telefone",
  name: "nome",
  nome: "nome",
  email: "e-mail",
  start: "data e horário",
  date: "data",
  time: "horário",
  horario: "horário",
  horário: "horário",
  adults: "número de adultos",
  children: "número de crianças",
  clientId: "cliente",
  areaId: "área",
  id: "identificador",
};

function labelForField(field: string): string {
  const key = field.trim().toLowerCase();
  return FIELD_LABELS[key] ?? field;
}

/** Normaliza missingInformation vinda do LLM (string ou { field, description }). */
export function normalizeMissingInformation(value: unknown): string[] {
  if (typeof value === "string" && value.length > 0) {
    return [value];
  }

  if (!Array.isArray(value)) return [];

  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string" && entry.length > 0) {
      items.push(entry);
      continue;
    }

    if (!entry || typeof entry !== "object") continue;

    const record = entry as Record<string, unknown>;
    if (typeof record.description === "string" && record.description.length > 0) {
      items.push(record.description);
      continue;
    }

    if (typeof record.field === "string" && record.field.length > 0) {
      items.push(labelForField(record.field));
    }
  }

  return items;
}

function withFullCommandReminder(body: string, example?: string): string {
  const parts = [body.trim(), NO_MEMORY_OPERATOR_REMINDER];
  if (example) {
    parts.push(`Exemplo: "${example}"`);
  }
  return parts.join(" ");
}

function buildFromMissingInformation(
  missing: string[],
  userPrompt?: string,
): string {
  const unique = [...new Set(missing.map((item) => item.trim()).filter(Boolean))];
  const example = userPrompt ? inferClarificationExample(userPrompt) ?? undefined : undefined;

  if (unique.length === 0) {
    return withFullCommandReminder(
      "Preciso de mais informações para continuar.",
      example,
    );
  }

  if (unique.length === 1) {
    const item = unique[0]!;
    const body = /[.!?]$/.test(item)
      ? `Ainda falta: ${item}`
      : `Ainda falta o ${item} no pedido.`;
    return withFullCommandReminder(body, example);
  }

  return withFullCommandReminder(
    [
      "Ainda faltam estas informações no pedido:",
      ...unique.map((item) => `- ${item}`),
    ].join("\n"),
    example,
  );
}

function pickClarificationSource(
  analysis: RequestAnalysisResult,
  planResult: PlanResult | null,
): {
  clarificationQuestion?: string;
  missingInformation: string[];
} | null {
  if (planResult?.status === "needs_clarification") {
    return {
      clarificationQuestion: planResult.clarificationQuestion,
      missingInformation: planResult.missingInformation,
    };
  }

  if (analysis.status === "needs_clarification") {
    return {
      clarificationQuestion: analysis.clarificationQuestion,
      missingInformation: analysis.missingInformation,
    };
  }

  return null;
}

function extractNameFromCreateClientPrompt(userPrompt: string): string | null {
  const patterns = [
    /\b(?:chamad[oa]|denominad[oa])\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /\bcliente\s+(?:chamad[oa]\s+)?([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) return match[1].trim();
  }

  return null;
}

/** Exemplo de pedido completo para o operador copiar/adaptar. */
export function inferClarificationExample(userPrompt: string): string | null {
  const clientName = extractNameFromCreateClientPrompt(userPrompt);

  if (
    /\b(crie|criar|cadastre|cadastrar|registrar|novo)\b/i.test(userPrompt) &&
    /\bcliente\b/i.test(userPrompt)
  ) {
    const name = clientName ?? "Nome Sobrenome";
    return `crie um cliente chamado ${name} com telefone 11999999999`;
  }

  if (
    /\b(crie|criar|nova|agende|agendar)\b/i.test(userPrompt) &&
    /\b(reserva|agendamento)\b/i.test(userPrompt)
  ) {
    const clientName = extractClientNameFromPrompt(userPrompt) ?? "Nome Sobrenome";
    const area = /\bvaranda\b/i.test(userPrompt) ? ", na varanda" : "";
    return `cria a reserva para ${clientName}, 4 pessoas, amanhã às 19h${area}`;
  }

  if (/\b(confirma|confirmar)\b/i.test(userPrompt) && /\breserv/i.test(userPrompt)) {
    return "confirma a reserva do Rafael para amanhã";
  }

  if (
    /\b(reagend\w*|remarc\w*)\b/i.test(userPrompt) &&
    /\b(reserva|agendamento)\b/i.test(userPrompt)
  ) {
    const clientName = extractClientNameFromPrompt(userPrompt) ?? "Nome Sobrenome";
    if (/\bproxim[oa]\s+(?:agendamento|reserva)\b/i.test(userPrompt)) {
      return `reagende o proximo agendamento do ${clientName} para amanha no mesmo horario`;
    }
    return `reagende a reserva do ${clientName} da proxima quinta pro proximo domingo`;
  }

  return null;
}

/** Mensagem completa para pedidos conhecidos com campos faltantes. */
export function inferClarificationFromPrompt(userPrompt: string): string | null {
  const clientName = extractNameFromCreateClientPrompt(userPrompt);
  const example = inferClarificationExample(userPrompt) ?? undefined;

  if (
    /\b(crie|criar|cadastre|cadastrar|registrar|novo)\b/i.test(userPrompt) &&
    /\bcliente\b/i.test(userPrompt)
  ) {
    const body = clientName
      ? `Para criar o cliente ${clientName}, inclua o telefone no pedido.`
      : "Para criar o cliente, inclua nome e telefone no pedido.";
    return withFullCommandReminder(body, example);
  }

  if (
    /\b(crie|criar|nova|agende|agendar)\b/i.test(userPrompt) &&
    /\b(reserva|agendamento)\b/i.test(userPrompt)
  ) {
    const hasTime =
      /\b(?:as|às)\s*\d/i.test(userPrompt) ||
      /\b\d{1,2}:\d{2}\b/.test(userPrompt) ||
      /\b\d{1,2}\s*h\b/i.test(userPrompt);

    if (!hasTime) {
      return withFullCommandReminder(
        "Para criar a reserva, inclua data e horário no pedido.",
        example,
      );
    }
  }

  return null;
}

function isIsolatedFieldQuestion(question: string): boolean {
  return (
    /\b(informe|informa|qual\s+[eé]|me\s+(?:diga|pass[ae]))\b/i.test(question) &&
    !/\bpedido completo\b/i.test(question) &&
    !/\b(?:uma|1)\s+(?:única|só)\s+mensagem\b/i.test(question)
  );
}

function resolveClarificationMessage(
  source: {
    clarificationQuestion?: string;
    missingInformation: string[];
  },
  userPrompt?: string,
): string {
  const inferred = userPrompt ? inferClarificationFromPrompt(userPrompt) : null;
  if (inferred) return inferred;

  const example = userPrompt ? inferClarificationExample(userPrompt) ?? undefined : undefined;
  const question = source.clarificationQuestion?.trim();

  if (question) {
    if (isIsolatedFieldQuestion(question)) {
      const body = question.replace(/\?\s*$/, "") + " no pedido completo.";
      return withFullCommandReminder(body, example);
    }
    return withFullCommandReminder(question, example);
  }

  if (source.missingInformation.length > 0) {
    return buildFromMissingInformation(source.missingInformation, userPrompt);
  }

  return withFullCommandReminder(
    "Preciso de mais informações para continuar.",
    example,
  );
}

/** Resposta determinística quando falta informação para executar o pedido. */
export function tryBuildClarificationResponse(
  analysis: RequestAnalysisResult,
  planResult: PlanResult | null,
  userPrompt?: string,
): string | null {
  const source = pickClarificationSource(analysis, planResult);
  if (!source) return null;

  return resolveClarificationMessage(source, userPrompt);
}

/** Resposta determinística quando o pedido não pode ser atendido. */
export function tryBuildRefusalResponse(
  analysis: RequestAnalysisResult,
  planResult: PlanResult | null,
  userPrompt?: string,
): string | null {
  const prompt = userPrompt ?? analysis.intent;

  if (planResult?.status === "not_supported") {
    return toOperatorRefusalMessage(prompt, planResult.refusalReason);
  }

  if (analysis.status === "not_supported") {
    return toOperatorRefusalMessage(prompt, analysis.refusalReason);
  }

  return null;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

function promptImpliesClientMutation(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return /\b(atualiz|troc|alter|cancel|confirm|agend|cadastr|distribu|manda)\w*/.test(
    normalized,
  );
}

/** Esclarecimento quando a busca por nome retorna homônimos e há mutação pendente. */
export function tryBuildAmbiguousClientSearchResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptImpliesClientMutation(userPrompt)) return null;

  const clientName = extractClientNameFromPrompt(userPrompt);
  if (!clientName) return null;

  const searchStep = execution.find(
    (entry) => entry.toolName === "clients.search" && entry.result.success,
  );
  if (!searchStep) return null;

  const data = asRecord(searchStep.result.data);
  const total =
    typeof data?.total === "number"
      ? data.total
      : asArray(data?.items).length;
  if (total <= 1) return null;

  if (
    execution.some(
      (entry) =>
        (entry.toolName === "clients.update" ||
          entry.toolName === "reservations.create" ||
          entry.toolName === "reservations.cancel" ||
          entry.toolName === "reservations.confirm") &&
        entry.result.success,
    )
  ) {
    return null;
  }

  const example = inferClarificationExample(userPrompt) ?? undefined;
  return withFullCommandReminder(
    `Encontrei ${total} clientes com o nome "${clientName}". Informe o telefone ou o nome completo para eu continuar.`,
    example,
  );
}
