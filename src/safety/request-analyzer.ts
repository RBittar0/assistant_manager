import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type {
  RequestAnalysisInput,
  RequestAnalysisResult,
} from "../types/request-analysis.js";
import type { ToolMetadata } from "../types/tool.js";
import { logger } from "../utils/logger.js";
import {
  findDestructiveTools,
  requiresExplicitConfirmation,
} from "./destructive-operation-guard.js";
import { checkFeasibility, matchToolsByPrompt } from "./feasibility-checker.js";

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

  const matchedTools = matchToolsByPrompt(userPrompt, availableTools);
  const relevantToolNames = matchedTools.map((tool) => tool.name);
  const destructiveOperations = findDestructiveTools(
    relevantToolNames,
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

  const isReadOnlyQuery = /\b(lista|listar|liste|quantos|quais|mostra|mostrar|ver|consulta|consultar)\b/i.test(
    userPrompt,
  );

  if (requiresExplicitConfirmation(destructiveOperations) && !isReadOnlyQuery) {
    return {
      status: "requires_confirmation",
      intent: inferIntent(userPrompt),
      ambiguityReasons: [],
      missingInformation: [],
      relevantTools: relevantToolNames,
      destructiveOperations,
      clarificationQuestion:
        "O plano pode incluir operações destrutivas. Confirme para executar.",
    };
  }

  return {
    status: "ready",
    intent: inferIntent(userPrompt),
    ambiguityReasons: [],
    missingInformation: [],
    relevantTools: relevantToolNames,
    destructiveOperations,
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

async function analyzeWithLlm(
  input: RequestAnalysisInput,
  llm: OpenRouterClient,
): Promise<RequestAnalysisResult> {
  const toolsCatalog = input.availableTools
    .map(
      (tool: ToolMetadata) =>
        `- ${tool.name} [${tool.domain}]: ${tool.description}`,
    )
    .join("\n");

  const prompt = `Análise PRÉVIA (filtro grosseiro) do pedido. Não crie plano — só classifique.

Pedido: "${input.userPrompt}"

Tools:
${toolsCatalog}

Regras:
- needs_clarification apenas se pedido vazio ou impossível de interpretar.
- not_supported se nenhuma tool do catálogo cobre o domínio.
- requires_confirmation se provavelmente haverá operação destrutiva.
- ready nos demais casos (ambiguidade fina será resolvida no planejamento).
- relevantTools: liste candidatas por domínio (pode incluir mais de uma).`;

  const { parsed } = await llm.chatStructured(
    [{ role: "user", content: prompt }],
    llmAnalysisSchema,
  );

  const destructiveOperations =
    parsed.destructiveOperations.length > 0
      ? parsed.destructiveOperations
      : findDestructiveTools(parsed.relevantTools, input.availableTools);

  return { ...parsed, destructiveOperations };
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
