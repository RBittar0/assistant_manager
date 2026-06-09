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

const AMBIGUOUS_PATTERNS = [
  /\bremarc(a|ar)\b.*\bjoão\b/i,
  /\bremarc(a|ar)\b.*\breserva\b/i,
  /\bcancel(a|ar)\b/i,
];

const MISSING_INFO_PATTERNS: Array<{
  pattern: RegExp;
  missing: string;
  question: string;
}> = [
  {
    pattern: /\bremarc(a|ar)\b.*\breserva\b/i,
    missing: "nova data e horário da reserva",
    question:
      "Para qual data e horário você deseja remarcar a reserva?",
  },
  {
    pattern: /\bcancel(a|ar)\b.*\breserva\b/i,
    missing: "confirmação explícita do cancelamento",
    question: "Você confirma o cancelamento desta reserva?",
  },
];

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

function analyzeWithRules(input: RequestAnalysisInput): RequestAnalysisResult {
  const { userPrompt, availableTools } = input;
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

  const ambiguityReasons: string[] = [];
  const missingInformation: string[] = [];
  let clarificationQuestion: string | undefined;

  const ambiguityMessage =
    "O pedido menciona uma ação que pode exigir dados adicionais do operador.";

  for (const pattern of AMBIGUOUS_PATTERNS) {
    if (pattern.test(userPrompt) && !ambiguityReasons.includes(ambiguityMessage)) {
      ambiguityReasons.push(ambiguityMessage);
    }
  }

  const hasDateOrTime =
    /\b(segunda|terça|quarta|quinta|sexta|sábado|domingo|\d{1,2}\/\d{1,2}|\d{1,2}h)\b/i.test(
      userPrompt,
    );

  for (const rule of MISSING_INFO_PATTERNS) {
    if (rule.pattern.test(userPrompt) && !hasDateOrTime) {
      missingInformation.push(rule.missing);
      clarificationQuestion ??= rule.question;
    }
  }

  if (/\bremarc(a|ar)\b/i.test(userPrompt) && !hasDateOrTime) {
    missingInformation.push("data ou horário de destino");
    clarificationQuestion ??=
      "Para qual data e horário você deseja remarcar a reserva?";
    ambiguityReasons.push("Data ou horário de destino não foram informados.");
  }

  if (missingInformation.length > 0) {
    return {
      status: "needs_clarification",
      intent: inferIntent(userPrompt),
      ambiguityReasons,
      missingInformation,
      relevantTools: relevantToolNames,
      destructiveOperations,
      clarificationQuestion,
    };
  }

  if (requiresExplicitConfirmation(destructiveOperations)) {
    return {
      status: "requires_confirmation",
      intent: inferIntent(userPrompt),
      ambiguityReasons: [],
      missingInformation: [],
      relevantTools: relevantToolNames,
      destructiveOperations,
      clarificationQuestion:
        "Esta operação é destrutiva ou irreversível. Confirma a execução?",
    };
  }

  if (relevantToolNames.length === 0) {
    return {
      status: "not_supported",
      intent: userPrompt,
      ambiguityReasons: [],
      missingInformation: [],
      relevantTools: [],
      destructiveOperations: [],
      refusalReason:
        "Não há tools registradas que correspondam a este pedido.",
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
        `- ${tool.name} [${tool.domain}] destructive=${tool.destructive}: ${tool.description}`,
    )
    .join("\n");

  const prompt = `Analise o pedido do operador e retorne JSON com os campos:
status, intent, ambiguityReasons, missingInformation, relevantTools, destructiveOperations, clarificationQuestion, refusalReason.

Pedido: "${input.userPrompt}"

Tools disponíveis:
${toolsCatalog}

Regras:
- Use apenas tools listadas em relevantTools.
- Marque requires_confirmation quando houver operações destrutivas.
- Se faltar informação obrigatória, use needs_clarification.
- Se não houver tool compatível, use not_supported.`;

  const { parsed } = await llm.chatStructured(
    [{ role: "user", content: prompt }],
    llmAnalysisSchema,
  );

  return parsed;
}

export async function analyzeRequest(
  input: RequestAnalysisInput,
  llm?: OpenRouterClient,
): Promise<RequestAnalysisResult> {
  logger.info("Analyzing user request", { prompt: input.userPrompt });

  if (llm?.isConfigured()) {
    try {
      const result = await analyzeWithLlm(input, llm);
      logger.info("Request analysis completed (LLM)", { status: result.status });
      return result;
    } catch (error) {
      logger.warn("LLM analysis failed, falling back to rules", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const result = analyzeWithRules(input);
  logger.info("Request analysis completed (rules)", { status: result.status });
  return result;
}
