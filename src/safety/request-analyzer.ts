import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type {
  RequestAnalysisInput,
  RequestAnalysisResult,
} from "../types/request-analysis.js";
import type { ToolMetadata } from "../types/tool.js";
import { formatToolForPlanner } from "../tools/enrich-metadata.js";
import {
  formatSessionContextForPrompt,
  promptReferencesMissingSessionContext,
} from "../utils/agent-context.js";
import { logger } from "../utils/logger.js";
import {
  checkFeasibility,
  matchToolsByPrompt,
  refineRelevantTools,
  shouldDeferClarificationToPlanner,
} from "./feasibility-checker.js";
import { getUnsupportedOperatorRequestReason } from "../utils/operator-refusal.js";

const llmAnalysisSchema = z.object({
  status: z.enum([
    "ready",
    "needs_clarification",
    "not_supported",
    "requires_confirmation",
  ]),
  intent: z.string(),
  ambiguityReasons: z.array(z.string()),
  missingInformation: z.array(z.string()),
  relevantTools: z.array(z.string()),
  destructiveOperations: z.array(z.string()),
  clarificationQuestion: z.string().optional(),
  refusalReason: z.string().optional(),
});

/**
 * Análise prévia (fase 1): filtro grosseiro antes do planejamento.
 * Ambiguidade fina e viabilidade de encadeamento ficam no Planner (fase 2).
 */
function analyzeWithRules(input: RequestAnalysisInput): RequestAnalysisResult {
  const { userPrompt, availableTools } = input;
  const trimmed = userPrompt.trim();

  const unsupportedReason = getUnsupportedOperatorRequestReason(trimmed);
  if (unsupportedReason) {
    return {
      status: "not_supported",
      intent: inferIntent(trimmed),
      ambiguityReasons: [],
      missingInformation: [],
      relevantTools: [],
      destructiveOperations: [],
      refusalReason: unsupportedReason,
    };
  }

  if (trimmed.length < 3) {
    return {
      status: "needs_clarification",
      intent: "pedido não identificado",
      ambiguityReasons: ["Pedido muito curto ou vazio"],
      missingInformation: ["descrição da tarefa desejada"],
      relevantTools: [],
      destructiveOperations: [],
      clarificationQuestion: "O que você gostaria que eu fizesse?",
    };
  }

  if (promptReferencesMissingSessionContext(trimmed)) {
    return {
      status: "needs_clarification",
      intent: "pedido com referência a contexto anterior",
      ambiguityReasons: [
        "Pedido referencia conversa anterior sem dados concretos neste turno",
      ],
      missingInformation: [
        "descrição completa da ação (o que fazer, para qual cliente, com quais dados)",
      ],
      relevantTools: [],
      destructiveOperations: [],
      clarificationQuestion:
        "Não tenho memória das mensagens anteriores. O que exatamente você gostaria que eu fizesse?",
    };
  }

  const matchedTools = matchToolsByPrompt(userPrompt, availableTools);
  const relevantToolNames = refineRelevantTools(
    userPrompt,
    matchedTools.map((tool) => tool.name),
    availableTools,
  );

  const feasibility = checkFeasibility(
    userPrompt,
    availableTools,
    relevantToolNames,
  );

  if (feasibility?.status === "not_supported") {
    return {
      status: "not_supported",
      intent: userPrompt,
      ambiguityReasons: [],
      missingInformation: [],
      relevantTools: [],
      destructiveOperations: [],
      refusalReason: feasibility.refusalReason,
    };
  }

  return {
    status: "ready",
    intent: inferIntent(userPrompt),
    ambiguityReasons: [],
    missingInformation: [],
    relevantTools: relevantToolNames,
    destructiveOperations: [],
  };
}

function inferIntent(userPrompt: string): string {
  const normalized = userPrompt.toLowerCase();

  if (normalized.includes("reserva")) {
    return "consultar ou modificar reservas";
  }
  if (normalized.includes("campanha")) {
    return "criar ou gerenciar campanha de marketing";
  }
  if (normalized.includes("cliente")) {
    return "consultar ou segmentar clientes";
  }
  if (normalized.includes("cupom")) {
    return "criar ou gerenciar cupons";
  }
  if (normalized.includes("cardápio") || normalized.includes("cardapio")) {
    return "gerenciar itens do cardápio";
  }

  return "atender solicitação operacional do CRM";
}

function buildAnalysisCatalog(
  userPrompt: string,
  availableTools: ToolMetadata[],
): string {
  const domainMatches = matchToolsByPrompt(userPrompt, availableTools);
  const catalogTools =
    domainMatches.length > 0 ? domainMatches : availableTools;

  return catalogTools.map(formatToolForPlanner).join("\n\n");
}

async function analyzeWithLlm(
  input: RequestAnalysisInput,
  llm: OpenRouterClient,
): Promise<RequestAnalysisResult> {
  const toolsCatalog = buildAnalysisCatalog(
    input.userPrompt,
    input.availableTools,
  );

  const prompt = `${formatSessionContextForPrompt()}

Análise PRÉVIA (filtro grosseiro) do pedido. Não crie plano — só classifique.

Pedido: "${input.userPrompt}"

Catálogo de tools (descrição, inputs e outputs):
${toolsCatalog}

Regras:
- needs_clarification APENAS se pedido vazio, ilegível ou domínio impossível de interpretar.
- not_supported se nenhuma tool do catálogo cobre o domínio.
- ready nos demais casos — campos como telefone, groupId, ids técnicos são resolvidos no planejamento via consultas à API.
- Exemplo: "crie um cliente chamado João" → ready (telefone no planejamento se faltar).
- Exemplo: "campanha de reativação para inativos há 60 dias com cupom 15%" → ready com clients.createGroup + coupons.create + coupons.assignGroup.
- Exemplo: "desative o cupom teste" → ready com coupons.list + coupons.deactivate.
- Exemplo: "detalhes do último pedido iFood" → ready com ifood.list + ifood.get (sem clients.search).
- Exemplo: "trocar o email do cliente que ligou no 5511... para maria@..." → ready com clients.search + clients.update.
- Exemplo: "Faz aquilo que combinamos ontem pro cliente" → needs_clarification (sem memória de sessão).
- Nomes citados no pedido NÃO são informação faltante nesta etapa.
- Nunca retorne requires_confirmation nesta etapa.
- relevantTools: liste todas as tools necessárias para o encadeamento.`;

  const { parsed } = await llm.chatStructured(
    [{ role: "user", content: prompt }],
    llmAnalysisSchema,
  );

  const status =
    parsed.status === "requires_confirmation" ? "ready" : parsed.status;

  const relevantTools = refineRelevantTools(
    input.userPrompt,
    parsed.relevantTools,
    input.availableTools,
  );

  return reconcileAnalysisWithRules(input, {
    ...parsed,
    status,
    relevantTools,
    destructiveOperations: [],
  });
}

function reconcileAnalysisWithRules(
  input: RequestAnalysisInput,
  llmResult: RequestAnalysisResult,
): RequestAnalysisResult {
  const unsupportedReason = getUnsupportedOperatorRequestReason(input.userPrompt);
  if (unsupportedReason) {
    return {
      status: "not_supported",
      intent: inferIntent(input.userPrompt),
      ambiguityReasons: [],
      missingInformation: [],
      relevantTools: [],
      destructiveOperations: [],
      refusalReason: unsupportedReason,
    };
  }

  if (promptReferencesMissingSessionContext(input.userPrompt)) {
    return {
      status: "needs_clarification",
      intent: "pedido com referência a contexto anterior",
      ambiguityReasons: [
        "Pedido referencia conversa anterior sem dados concretos neste turno",
      ],
      missingInformation: [
        "descrição completa da ação (o que fazer, para qual cliente, com quais dados)",
      ],
      relevantTools: [],
      destructiveOperations: [],
      clarificationQuestion:
        "Não tenho memória das mensagens anteriores. O que exatamente você gostaria que eu fizesse?",
    };
  }

  const rulesResult = analyzeWithRules(input);

  const mergedTools = refineRelevantTools(
    input.userPrompt,
    [...new Set([...llmResult.relevantTools, ...rulesResult.relevantTools])],
    input.availableTools,
  );

  const vagueClarification =
    llmResult.status === "needs_clarification" &&
    !llmResult.clarificationQuestion?.trim() &&
    llmResult.missingInformation.length === 0;

  const deferToPlanner = shouldDeferClarificationToPlanner(input.userPrompt);
  const hasActionableTools = mergedTools.length > 0;

  if (
    llmResult.status === "needs_clarification" &&
    (deferToPlanner || (vagueClarification && hasActionableTools))
  ) {
    return {
      ...llmResult,
      status: "ready",
      relevantTools: mergedTools,
      intent: llmResult.intent || rulesResult.intent,
      missingInformation: [],
      clarificationQuestion: undefined,
    };
  }

  if (llmResult.status === "not_supported" && hasActionableTools) {
    return {
      ...llmResult,
      status: "ready",
      relevantTools: mergedTools,
      intent: llmResult.intent || rulesResult.intent,
      refusalReason: undefined,
    };
  }

  return {
    ...llmResult,
    relevantTools: mergedTools.length > 0 ? mergedTools : llmResult.relevantTools,
  };
}

export async function analyzeRequest(
  input: RequestAnalysisInput,
  llm?: OpenRouterClient,
): Promise<RequestAnalysisResult> {
  logger.info("Análise prévia do pedido", { prompt: input.userPrompt });

  if (llm?.isConfigured()) {
    try {
      const result = await analyzeWithLlm(input, llm);
      logger.info("Análise prévia concluída (LLM)", { status: result.status });
      return result;
    } catch (error) {
      logger.warn("Análise LLM falhou, usando regras", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const result = analyzeWithRules(input);
  logger.info("Análise prévia concluída (regras)", { status: result.status });
  return result;
}
