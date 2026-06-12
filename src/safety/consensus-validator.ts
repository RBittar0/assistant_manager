import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type { Plan, PlanStep } from "../types/plan.js";
import { formatAgentContextForPrompt } from "../utils/agent-context.js";
import { logger } from "../utils/logger.js";

export const DEFAULT_CONSENSUS_RUNS = 3;

const voteSchema = z.object({
  aligned: z.boolean(),
  reasoning: z.string(),
});

export interface ConsensusVote {
  run: number;
  aligned: boolean;
  reasoning: string;
}

export interface ConsensusResult {
  passed: boolean;
  runs: number;
  alignedCount: number;
  requiredCount: number;
  votes: ConsensusVote[];
}

function formatDestructiveSteps(steps: PlanStep[]): string {
  const destructive = steps.filter((step) => step.requiresConfirmation);
  if (destructive.length === 0) return "(nenhum step destrutivo)";

  return destructive
    .map((step) => {
      const params =
        Object.keys(step.parameters).length > 0
          ? ` | params: ${JSON.stringify(step.parameters)}`
          : "";
      const bindings = step.parameterBindings
        ? ` | bindings: ${JSON.stringify(step.parameterBindings)}`
        : "";
      return `- ${step.toolName}: ${step.description}${params}${bindings}`;
    })
    .join("\n");
}

function buildValidatorPrompt(
  userPrompt: string,
  plan: Plan,
  runIndex: number,
  totalRuns: number,
): string {
  const angles = [
    "Avalie se as operações irreversíveis planejadas correspondem exatamente ao que o operador pediu.",
    "Verifique se executar os steps destrutivos abaixo atende a intenção do pedido sem ações extras ou incorretas.",
    "Identifique qualquer divergência entre o pedido do operador e as operações irreversíveis que seriam executadas.",
  ];

  return `${formatAgentContextForPrompt()}

Validação de consenso (${runIndex + 1}/${totalRuns}).

${angles[runIndex % angles.length]}

Pedido do operador:
"${userPrompt}"

Intenção do plano: ${plan.intent}

Operações irreversíveis planejadas:
${formatDestructiveSteps(plan.steps)}

Contexto dos demais steps (somente leitura):
${plan.steps
  .filter((step) => !step.requiresConfirmation)
  .map((step) => `- ${step.toolName}: ${step.description}`)
  .join("\n") || "(nenhum)"}

Regras:
- Use as datas ISO indicadas no plano e na intenção — não recalcule dias da semana.
- Em reagendamentos, buscar cliente e reserva por nome/data nos steps anteriores é esperado — não exija telefone nem detalhes que vêm da API.

Responda JSON com:
- aligned: true se as operações destrutivas refletem o pedido; false se houver divergência, alvo errado ou ação não solicitada.
- reasoning: justificativa curta em português.`;
}

async function runSingleVote(
  llm: OpenRouterClient,
  userPrompt: string,
  plan: Plan,
  runIndex: number,
  totalRuns: number,
): Promise<ConsensusVote> {
  const { parsed } = await llm.chatStructured(
    [
      {
        role: "user",
        content: buildValidatorPrompt(userPrompt, plan, runIndex, totalRuns),
      },
    ],
    voteSchema,
  );

  return {
    run: runIndex + 1,
    aligned: parsed.aligned,
    reasoning: parsed.reasoning,
  };
}

function computeRequiredCount(runs: number): number {
  return Math.ceil(runs / 2);
}

/**
 * Executa N validações independentes via LLM e exige maioria simples
 * para aprovar operações que precisam de confirmação.
 */
export async function validateDestructivePlanConsensus(
  userPrompt: string,
  plan: Plan,
  llm: OpenRouterClient,
  runs: number = DEFAULT_CONSENSUS_RUNS,
): Promise<ConsensusResult> {
  logger.info("Iniciando validação de consenso", { runs });

  const votes = await Promise.all(
    Array.from({ length: runs }, (_, index) =>
      runSingleVote(llm, userPrompt, plan, index, runs),
    ),
  );

  const alignedCount = votes.filter((vote) => vote.aligned).length;
  const requiredCount = computeRequiredCount(runs);
  const passed = alignedCount >= requiredCount;

  logger.info("Validação de consenso concluída", {
    passed,
    alignedCount,
    requiredCount,
    runs,
  });

  return { passed, runs, alignedCount, requiredCount, votes };
}
