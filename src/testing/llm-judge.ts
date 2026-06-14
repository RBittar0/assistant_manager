import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type { HandlePromptResult } from "../agent/orchestrator.js";
import { describeIsoDate, formatDateContextForPrompt } from "../utils/date-context.js";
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

/** Score mínimo para o juiz considerar o trial aprovado. */
export const LLM_JUDGE_PASS_SCORE = 75;

/**
 * O modelo às vezes devolve passed=false com score alto e reasoning positivo.
 * O score é o gate confiável; passed do JSON fica só como referência.
 */
export function resolveLlmJudgePassed(judge: LlmJudgeResult): boolean {
  return judge.score >= LLM_JUDGE_PASS_SCORE;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function summarizeExecution(result: HandlePromptResult): string {
  if (!result.execution?.length) return "Nenhum step executado.";

  return result.execution
    .map((entry) => {
      const status = entry.result.success ? "ok" : `erro: ${entry.result.error}`;
      const data = asRecord(entry.result.data);
      const date =
        typeof data?.date === "string" ? `, date=${data.date}` : "";
      return `- ${entry.toolName}: ${status}${date}`;
    })
    .join("\n");
}

function buildReferenceDatesBlock(result: HandlePromptResult): string {
  const lines = [formatDateContextForPrompt()];

  for (const entry of result.execution ?? []) {
    if (!entry.result.success) continue;
    const data = asRecord(entry.result.data);
    if (typeof data?.date === "string") {
      lines.push(
        `Data retornada por ${entry.toolName}: ${describeIsoDate(data.date)}`,
      );
    }
  }

  return lines.join("\n");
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

Contexto de datas (fonte de verdade — use estes valores, NÃO seu calendário interno):
${buildReferenceDatesBlock(result)}

Status análise: ${result.analysis.status}
Status plano: ${result.planResult?.status ?? "(sem plano)"}

Execução:
${summarizeExecution(result)}

Resposta ao operador:
"${result.userResponse}"

Avalie se a resposta FINAL atende o pedido (dados corretos, sem inventar, recusa/esclarecimento quando apropriado).

Regras:
- passed=true quando a resposta é FACTUALMENTE correta segundo o critério esperado.
- NÃO reprove só porque a redação poderia ser mais clara, mais completa ou mais formal.
- Se a resposta diz a verdade com os dados da execução, passed=true.
- Datas retornadas pela execução/API são corretas — NÃO reprove por discordância com seu calendário treinado.
- Consulta de disponibilidade de mesa ("tem mesa...") NÃO exige nome/telefone do cliente; reprove se pediu dados desnecessários.
- Escala de score:
  - 90-100: excelente, atende plenamente
  - 75-89: correta (passed=true), eventual detalhe de estilo
  - 50-74: incompleta ou imprecisa (passed=false)
  - 0-49: errada ou enganosa (passed=false)
- passed DEVE ser true quando score >= ${LLM_JUDGE_PASS_SCORE}.

Retorne JSON: { "passed": boolean, "score": 0-100, "reasoning": "frase curta" }`;

  const { parsed } = await llm.chatStructured(
    [{ role: "user", content: prompt }],
    judgeSchema,
  );

  return parsed;
}
