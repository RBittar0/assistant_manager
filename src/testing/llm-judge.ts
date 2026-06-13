import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type { HandlePromptResult } from "../agent/orchestrator.js";
import type { EvalCase } from "./types.js";

const judgeSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  reasoning: z.string(),
});

export interface LlmJudgeResult {
  passed: boolean;
  score: number;
  reasoning: string;
}

function summarizeExecution(result: HandlePromptResult): string {
  if (!result.execution?.length) return "Nenhum step executado.";

  return result.execution
    .map((entry) => {
      const status = entry.result.success ? "ok" : `erro: ${entry.result.error}`;
      return `- ${entry.toolName}: ${status}`;
    })
    .join("\n");
}

export async function judgeWithLlm(
  evalCase: EvalCase,
  result: HandlePromptResult,
  llm: OpenRouterClient,
): Promise<LlmJudgeResult> {
  const prompt = `Você é um avaliador de qualidade de um agente CRM.

Pedido do operador:
"${evalCase.prompt}"

Critério esperado:
${evalCase.llmJudgeHint ?? "A resposta deve atender o pedido de forma correta e honesta."}

Status análise: ${result.analysis.status}
Status plano: ${result.planResult?.status ?? "(sem plano)"}

Execução:
${summarizeExecution(result)}

Resposta ao operador:
"${result.userResponse}"

Avalie se a resposta FINAL atende o pedido (dados corretos, sem inventar, recusa/esclarecimento quando apropriado).
Retorne JSON: { "passed": boolean, "score": 0-100, "reasoning": "frase curta" }`;

  const { parsed } = await llm.chatStructured(
    [{ role: "user", content: prompt }],
    judgeSchema,
  );

  return parsed;
}
