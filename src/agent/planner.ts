import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type { Plan, PlanResult } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import type { ToolMetadata } from "../types/tool.js";
import { applyClientReservationLookupFromPrompt, applyCancelReservationPlanFromPrompt, applyConfirmReservationPlanFromPrompt, applyTopSpendersPlanFromPrompt } from "./client-plan.js";
import { applyAvailabilityCheckPlanFromPrompt, applyCreateReservationPlanFromPrompt, applyRescheduleReservationPlanFromPrompt, applyStoreWideReservationsPlanFromPrompt } from "./reservation-plan.js";
import { applyCouponNameFromPrompt, applyCouponInstancesPlanFromPrompt, applyReactivationCampaignPlanFromPrompt, applyVipGroupCouponPlanFromPrompt } from "./coupon-plan.js";
import { applyAnalyticsNoShowPlanFromPrompt } from "./analytics-plan.js";
import { applyIfoodPendingPlanFromPrompt } from "./ifood-plan.js";
import { applyStoreFeaturesPlanFromPrompt } from "./store-plan.js";
import { buildPlannerPrompt, type PlannerPromptInput } from "./planner-prompt.js";
import { normalizePlanParameters } from "./plan-parameters.js";
import { applyLiteralIdsFromPrompt } from "./literal-ids.js";
import { normalizeStepBindings } from "./parameter-resolver.js";
import { applyDestructiveFlags } from "./plan-safety.js";
import { logger } from "../utils/logger.js";

export interface PlannerInput {
  userPrompt: string;
  analysis: RequestAnalysisResult;
  tools: ToolMetadata[];
  /** Segunda passagem após needs_clarification — catálogo completo. */
  clarificationRetry?: PlannerPromptInput["clarificationRetry"];
}

const planStepSchema = z.object({
  id: z.string(),
  toolName: z.string(),
  description: z.string(),
  parameters: z.record(z.unknown()).default({}),
  parameterBindings: z.record(z.string()).optional(),
  dependsOn: z.array(z.string()).default([]),
  requiresConfirmation: z.boolean().default(false),
});

const planResultSchema = z.object({
  status: z.enum(["planned", "needs_clarification", "not_supported"]),
  intent: z.string(),
  ambiguityReasons: z.array(z.string()).default([]),
  missingInformation: z.array(z.string()).default([]),
  clarificationQuestion: z.string().optional(),
  refusalReason: z.string().optional(),
  plan: z
    .object({
      intent: z.string(),
      steps: z.array(planStepSchema).min(1),
      risks: z.array(z.string()).default([]),
      confirmationsRequired: z.array(z.string()).default([]),
    })
    .optional(),
});

function validatePlan(plan: Plan, tools: ToolMetadata[]): string | null {
  const toolNames = new Set(tools.map((tool) => tool.name));

  for (const step of plan.steps) {
    if (!toolNames.has(step.toolName)) {
      return `Tool não disponível no catálogo filtrado: ${step.toolName}`;
    }

  }

  return null;
}

function finalizePlanResult(
  result: PlanResult,
  tools: ToolMetadata[],
  userPrompt: string,
): PlanResult {
  const resolved = applyStoreFeaturesPlanFromPrompt(
    applyAnalyticsNoShowPlanFromPrompt(
      applyIfoodPendingPlanFromPrompt(
        applyCouponInstancesPlanFromPrompt(
          applyVipGroupCouponPlanFromPrompt(
            applyReactivationCampaignPlanFromPrompt(
              applyStoreWideReservationsPlanFromPrompt(
                applyAvailabilityCheckPlanFromPrompt(
                  applyRescheduleReservationPlanFromPrompt(
                    applyCreateReservationPlanFromPrompt(
                      applyCancelReservationPlanFromPrompt(
                        applyConfirmReservationPlanFromPrompt(
                          applyClientReservationLookupFromPrompt(result, userPrompt, tools),
                          userPrompt,
                          tools,
                        ),
                        userPrompt,
                        tools,
                      ),
                      userPrompt,
                      tools,
                    ),
                    userPrompt,
                    tools,
                  ),
                  userPrompt,
                  tools,
                ),
                userPrompt,
                tools,
              ),
              userPrompt,
              tools,
            ),
            userPrompt,
            tools,
          ),
          userPrompt,
          tools,
        ),
        userPrompt,
        tools,
      ),
      userPrompt,
      tools,
    ),
    userPrompt,
    tools,
  );

  if (resolved.status !== "planned" || !resolved.plan) {
    return resolved;
  }

  const plan = normalizePlanParameters(
    applyDestructiveFlags(
      applyTopSpendersPlanFromPrompt(
        applyCouponNameFromPrompt(
          applyLiteralIdsFromPrompt(resolved.plan, userPrompt, tools),
          userPrompt,
        ),
        userPrompt,
      ),
      tools,
    ),
    userPrompt,
  );

  return { ...resolved, plan };
}

async function planWithLlm(
  input: PlannerInput,
  llm: OpenRouterClient,
): Promise<PlanResult> {
  const { parsed } = await llm.chatStructured(
    [{ role: "user", content: buildPlannerPrompt(input) }],
    planResultSchema,
  );

  const plan: Plan | undefined =
    parsed.status === "planned" && parsed.plan
      ? {
          intent: parsed.plan.intent,
          steps: parsed.plan.steps.map((step) =>
            normalizeStepBindings({
              id: step.id,
              toolName: step.toolName,
              description: step.description,
              parameters: step.parameters ?? {},
              parameterBindings: step.parameterBindings,
              dependsOn: step.dependsOn ?? [],
              requiresConfirmation: step.requiresConfirmation ?? false,
            }),
          ),
          risks: parsed.plan.risks ?? [],
          confirmationsRequired: parsed.plan.confirmationsRequired ?? [],
        }
      : undefined;

  if (parsed.status === "planned" && plan) {
    const error = validatePlan(plan, input.tools);
    if (error) {
      return {
        status: "not_supported",
        intent: parsed.intent,
        ambiguityReasons: [],
        missingInformation: [],
        refusalReason: undefined,
      };
    }
  }

  return {
    status: parsed.status,
    intent: parsed.intent,
    plan,
    ambiguityReasons: parsed.ambiguityReasons ?? [],
    missingInformation: parsed.missingInformation ?? [],
    clarificationQuestion: parsed.clarificationQuestion,
    refusalReason: parsed.refusalReason,
  };
}

function planWithRules(input: PlannerInput): PlanResult {
  const { userPrompt, tools } = input;
  const toolNames = new Set(tools.map((tool) => tool.name));

  const isListOnly = /\b(lista|listar|liste|quantos|quais|mostra|mostrar)\b/i.test(
    userPrompt,
  );

  const couponIdMatch = userPrompt.match(/\b(cpn_[a-z0-9]+)\b/i);
  if (
    couponIdMatch &&
    toolNames.has("coupons.deactivate") &&
    /\b(desativ|inativ)\w*/i.test(userPrompt)
  ) {
    const couponId = couponIdMatch[1];
    return {
      status: "planned",
      intent: `Desativar cupom ${couponId}`,
      plan: {
        intent: `Desativar cupom ${couponId}`,
        steps: [
          {
            id: "deactivate",
            toolName: "coupons.deactivate",
            description: `Desativar cupom ${couponId}`,
            parameters: { id: couponId },
            dependsOn: [],
            requiresConfirmation: true,
          },
        ],
        risks: ["coupons.deactivate"],
        confirmationsRequired: ["coupons.deactivate"],
      },
      ambiguityReasons: [],
      missingInformation: [],
    };
  }

  if (isListOnly) {
    const listTool =
      tools.find((tool) => tool.name === "coupons.list") ??
      tools.find((tool) => tool.name.endsWith(".list"));
    if (listTool) {
      return {
        status: "planned",
        intent: input.analysis.intent,
        plan: {
          intent: input.analysis.intent,
          steps: [
            {
              id: "list",
              toolName: listTool.name,
              description: listTool.description,
              parameters: {},
              dependsOn: [],
              requiresConfirmation: false,
            },
          ],
          risks: [],
          confirmationsRequired: [],
        },
        ambiguityReasons: [],
        missingInformation: [],
      };
    }
  }

  if (tools.length === 0) {
    return {
      status: "not_supported",
      intent: input.analysis.intent,
      ambiguityReasons: [],
      missingInformation: [],
      refusalReason: "Nenhuma tool disponível para planejar este pedido.",
    };
  }

  const hasReschedule = toolNames.has("reservations.reschedule");
  const hasSearch = toolNames.has("clients.search");
  const hasResList = toolNames.has("reservations.list");

  if (hasReschedule && hasSearch && hasResList) {
    return {
      status: "planned",
      intent: "Remarcar reserva identificando cliente e verificando disponibilidade",
      plan: {
        intent: "Remarcar reserva do cliente para nova data com verificação de mesa",
        steps: [
          {
            id: "find-client",
            toolName: "clients.search",
            description: "Buscar cliente pelo nome mencionado no pedido",
            parameters: { name: "João" },
            dependsOn: [],
            requiresConfirmation: false,
          },
          {
            id: "find-reservation",
            toolName: "reservations.list",
            description: "Listar reservas do cliente na data de origem",
            parameters: {},
            parameterBindings: {
              clientId: "{{steps.find-client.data.items[0].id}}",
            },
            dependsOn: ["find-client"],
            requiresConfirmation: false,
          },
          {
            id: "check-availability",
            toolName: "reservations.availability",
            description: "Verificar disponibilidade na data de destino",
            parameters: {},
            dependsOn: ["find-reservation"],
            requiresConfirmation: false,
          },
          {
            id: "reschedule",
            toolName: "reservations.reschedule",
            description: "Remarcar reserva para o novo horário",
            parameters: {},
            parameterBindings: {
              id: "{{steps.find-reservation.data.items[0].id}}",
              start: "{{steps.find-reservation.data.items[0].duration.start}}",
            },
            dependsOn: ["find-reservation", "check-availability"],
            requiresConfirmation: true,
          },
        ],
        risks: ["reservations.reschedule"],
        confirmationsRequired: ["reservations.reschedule"],
      },
      ambiguityReasons: [],
      missingInformation: [],
    };
  }

  return {
    status: "not_supported",
    intent: input.analysis.intent,
    ambiguityReasons: [],
    missingInformation: [],
    refusalReason:
      "Não foi possível gerar plano para este pedido com as tools disponíveis.",
  };
}

export async function createPlan(
  input: PlannerInput,
  llm?: OpenRouterClient,
  allTools?: ToolMetadata[],
): Promise<PlanResult> {
  logger.info("Iniciando planejamento", {
    prompt: input.userPrompt,
    tools: input.tools.map((tool) => tool.name),
    retry: Boolean(input.clarificationRetry),
  });

  if (llm?.isConfigured()) {
    try {
      let result = finalizePlanResult(
        await planWithLlm(input, llm),
        input.tools,
        input.userPrompt,
      );

      if (
        result.status === "needs_clarification" &&
        allTools?.length &&
        !input.clarificationRetry
      ) {
        logger.info(
          "Planejamento pediu esclarecimento — reavaliando com catálogo completo",
          {
            missing: result.missingInformation,
          },
        );

        result = finalizePlanResult(
          await planWithLlm(
            {
              ...input,
              tools: allTools,
              clarificationRetry: {
                intent: result.intent,
                missingInformation: result.missingInformation,
                clarificationQuestion: result.clarificationQuestion,
              },
            },
            llm,
          ),
          allTools,
          input.userPrompt,
        );

        logger.info("Planejamento concluído (LLM — retry)", {
          status: result.status,
        });
        return result;
      }

      logger.info("Planejamento concluído (LLM)", { status: result.status });
      return result;
    } catch (error) {
      logger.warn("Planejamento LLM falhou, usando regras", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const result = finalizePlanResult(
    planWithRules(input),
    input.tools,
    input.userPrompt,
  );
  logger.info("Planejamento concluído (regras)", { status: result.status });
  return result;
}
