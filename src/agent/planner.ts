import { z } from "zod";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import type { Plan, PlanResult } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import type { ToolMetadata } from "../types/tool.js";
import { applyClientReservationLookupFromPrompt, applyConfirmReservationPlanFromPrompt, applyTopSpendersPlanFromPrompt } from "./client-plan.js";
import { applyCreateReservationPlanFromPrompt, applyRescheduleReservationPlanFromPrompt } from "./reservation-plan.js";
import { applyCouponNameFromPrompt } from "./coupon-plan.js";
import { formatAgentContextForPrompt } from "../utils/agent-context.js";
import { normalizePlanParameters } from "./plan-parameters.js";
import { applyLiteralIdsFromPrompt } from "./literal-ids.js";
import { normalizeStepBindings } from "./parameter-resolver.js";
import { applyDestructiveFlags } from "./plan-safety.js";
import { formatToolForPlanner } from "../tools/enrich-metadata.js";
import { logger } from "../utils/logger.js";

export interface PlannerInput {
  userPrompt: string;
  analysis: RequestAnalysisResult;
  tools: ToolMetadata[];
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
  const resolved = applyRescheduleReservationPlanFromPrompt(
    applyCreateReservationPlanFromPrompt(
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

function buildPlannerPrompt(input: PlannerInput): string {
  const catalog = input.tools.map(formatToolForPlanner).join("\n\n");
  const destructive = input.tools
    .filter((tool) => tool.destructive)
    .map((tool) => tool.name);

  return `Você é o planejador do Dionísio Assistant. Crie um plano de execução em JSON.

${formatAgentContextForPrompt()}

Pedido do operador:
"${input.userPrompt}"

Intenção detectada na análise prévia: ${input.analysis.intent}
Tools candidatas (use APENAS estas): ${input.tools.map((t) => t.name).join(", ")}
Operações destrutivas no catálogo: ${destructive.join(", ") || "nenhuma"}

Catálogo detalhado:
${catalog}

Regras:
1. Retorne JSON com: status, intent, ambiguityReasons, missingInformation, clarificationQuestion, refusalReason, plan.
2. status="planned" somente se conseguir montar steps executáveis com as tools acima.
3. status="needs_clarification" se faltar dado que não possa ser obtido via steps anteriores (ex: data/horário indefinidos, ambiguidade entre vários clientes homônimos). Nomes de cupom/cliente no pedido podem ser resolvidos com coupons.list ou clients.search + parameterBindings — não peça id nestes casos. Se o operador informar ID explícito (cpn_..., cli_..., grp_..., res_...), use-o literalmente em parameters e NÃO crie step de list/search só para obtê-lo.
4. status="not_supported" se as tools não cobrem o pedido.
5. Cada step precisa de: id, toolName, description, parameters, dependsOn, requiresConfirmation.
6. Use parameterBindings para referenciar saídas de steps anteriores:
   Formato: "{{steps.<step-id>.data.<caminho>}}"
   Exemplo cliente: "{{steps.find-client.data.items[0].id}}"
   Exemplo cupom por nome: coupons.list → "{{steps.<list-id>.data.items[?name=TESTE15].id}}"
   Exemplo cupom por desconto: coupons.list → "{{steps.<list-id>.data.items[?benefit.text~=66%].id}}"
   Filtro status em coupons.list: use "active" ou "inactive" (não "ativo"/"inativo").
7. parameters contém apenas valores literais; bindings vão em parameterBindings.
8. Steps destrutivos devem ter requiresConfirmation=true.
9. Ordene steps por dependsOn (buscar cliente → buscar reserva → consultar → ação).
10. Não invente tools nem campos de input que não existam no catálogo.
11. Em coupons.create, se o operador informar o nome do cupom (ex: "cupom TESTE40"), use exatamente esse nome no campo name. Caso contrário, escolha um name descritivo — o sistema formata para o padrão do CRM (BEMVINDO10, VOLTASEMPRE): maiúsculas, sem espaços.
12. clients.topSpenders retorna items[] com client{name,...}, spent e couponsUsed. Se o pedido combina gasto mínimo com "nunca usaram cupom", use APENAS clients.topSpenders e filtre couponsUsed === 0 — NÃO chame coupons.instances nem clients.list para verificar uso de cupom.
13. Agendamentos/reservas por nome de cliente (ex: "o João possui agendamento?", "quando é a reserva de Rafael?"): use clients.search com o nome citado → reservations.list ou clients.reservations com clientId/id via binding. NÃO peça telefone nem cli_... ao operador.
14. Para filtrar reservas por dia ("quinta-feira", "amanhã"), calcule a data ISO (YYYY-MM-DD) a partir da data de referência acima e use em reservations.list.parameters.date quando disponível.
15. Confirmar reserva por nome (ex: "confirma a reserva do Rafael para amanhã"): clients.search → reservations.list com date + clientId → reservations.confirm com id via binding. NÃO peça res_... ao operador. dependsOn deve ser array, ex: ["step-anterior"].
16. Em reservations.create, informe adults/children/clientId/areaId; NÃO calcule start manualmente — o sistema deriva o timestamp a partir da data relativa e horário citados no pedido. Para reservar por NOME de cliente, use clients.search → reservations.availability (opcional) → reservations.create com clientId via binding — NÃO peça telefone se o cliente já está cadastrado.
17. areaId opcional: area_salao (salão), area_varanda (varanda), area_mezanino (mezanino).
18. Reagendar por nome (ex: "reagende a reserva do Rafael da quinta pro domingo", "reagende o proximo agendamento do Rafael para amanha no mesmo horario"): clients.search → reservations.list (date da origem, ou sem date se for "proximo agendamento") + clientId → reservations.reschedule com id via binding. O novo horário mantém o da reserva original quando o operador disser "mesmo horario". Se pedir confirmar em seguida, acrescente reservations.confirm após reschedule. NÃO peça telefone, adultos ou área — vêm da reserva existente.
19. Você não tem memória de mensagens anteriores. Se o pedido referir algo de "antes" sem dados concretos, use needs_clarification e peça as informações completas neste pedido.`;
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
        refusalReason: error,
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
): Promise<PlanResult> {
  logger.info("Iniciando planejamento", {
    prompt: input.userPrompt,
    tools: input.tools.map((tool) => tool.name),
  });

  if (llm?.isConfigured()) {
    try {
      const result = finalizePlanResult(
        await planWithLlm(input, llm),
        input.tools,
        input.userPrompt,
      );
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
