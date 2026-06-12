import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import {
  extractCouponDiscountHintFromPrompt,
  extractCouponNameFromPrompt,
  extractInactiveDaysFromPrompt,
  normalizeCouponListStatus,
  promptAsksInactiveCoupons,
  promptAsksReactivationCampaign,
  resolveCouponIdBinding,
} from "../utils/coupon-reference.js";

const COUPON_ID_TOOLS = new Set([
  "coupons.deactivate",
  "coupons.instances",
  "coupons.get",
  "coupons.update",
  "coupons.analytics",
]);

function mentionsClients(userPrompt: string): boolean {
  return /\bcliente?s?\b/i.test(userPrompt);
}

function stripEmptyParameters(
  parameters: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(parameters).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );
}

function applyIdBindingToStep(
  step: PlanStep,
  listStepId: string,
  idBinding: string,
): PlanStep {
  return {
    ...step,
    parameters: stripEmptyParameters(
      Object.fromEntries(
        Object.entries(step.parameters).filter(([key]) => key !== "id"),
      ),
    ),
    parameterBindings: {
      ...step.parameterBindings,
      id: idBinding,
    },
    dependsOn: [...new Set([...step.dependsOn, listStepId])],
  };
}

/**
 * Ajusta plano para resolver cupom por nome ou desconto via coupons.list + binding.
 */
export function applyCouponNameFromPrompt(
  plan: Plan,
  userPrompt: string,
): Plan {
  const couponName = extractCouponNameFromPrompt(userPrompt);
  const idBindingPreview = resolveCouponIdBinding("list-coupons", userPrompt);

  let steps = plan.steps.map((step) => {
    if (step.toolName === "coupons.list") {
      const parameters = normalizeCouponListStatus(step.parameters);

      // Busca inativos: lista todos (sem filtro) para não perder cupons fora do filtro da API
      if (promptAsksInactiveCoupons(userPrompt)) {
        delete parameters.status;
      }

      return { ...step, parameters };
    }
    return step;
  });

  if (promptAsksInactiveCoupons(userPrompt)) {
    steps = steps.filter(
      (step) =>
        step.toolName !== "coupons.instances" ||
        !/\binst[aâ]ncias?\b/i.test(step.description),
    );
  }

  const createIndex = steps.findIndex(
    (step) => step.toolName === "coupons.create",
  );
  if (createIndex !== -1 && couponName) {
    steps[createIndex] = {
      ...steps[createIndex],
      parameters: {
        ...steps[createIndex].parameters,
        name: couponName,
      },
    };
  }

  const actionIndexes = steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => COUPON_ID_TOOLS.has(step.toolName));

  const hasInstances = actionIndexes.some(
    ({ step }) => step.toolName === "coupons.instances",
  );

  if (actionIndexes.length === 0) {
    return { ...plan, steps };
  }

  if (!idBindingPreview) {
    return { ...plan, steps };
  }

  let listStep = steps.find((step) => step.toolName === "coupons.list");
  let listStepId = listStep?.id;

  if (!listStep) {
    listStepId = "list-coupons";
    listStep = {
      id: listStepId,
      toolName: "coupons.list",
      description: "Listar cupons para localizar o cupom citado",
      parameters: {},
      dependsOn: [],
      requiresConfirmation: false,
    };
    steps = [listStep, ...steps];
  }

  const idBinding = resolveCouponIdBinding(listStepId!, userPrompt)!;

  for (const { index } of actionIndexes) {
    steps[index] = applyIdBindingToStep(steps[index]!, listStepId!, idBinding);
  }

  if (hasInstances && mentionsClients(userPrompt)) {
    const hasClientList = steps.some((step) => step.toolName === "clients.list");
    if (!hasClientList) {
      const instancesStep = steps.find(
        (step) => step.toolName === "coupons.instances",
      );
      steps.push({
        id: "list-clients",
        toolName: "clients.list",
        description: "Listar clientes para identificar quem recebeu o cupom",
        parameters: {},
        dependsOn: instancesStep ? [instancesStep.id] : [],
        requiresConfirmation: false,
      });
    }
  }

  return { ...plan, steps };
}

function fixReactivationPlan(
  result: PlanResult,
  days: number,
  discount: string,
): PlanResult {
  if (!result.plan) return result;

  const steps = result.plan.steps
    .filter((step) => step.toolName !== "coupons.assignGroup")
    .map((step) => {
      if (step.toolName === "clients.inactive") {
        return { ...step, parameters: { ...step.parameters, days } };
      }
      if (step.toolName === "coupons.create") {
        return {
          ...step,
          parameters: {
            ...step.parameters,
            benefitText: discount,
            type: step.parameters.type ?? "singleCode",
          },
        };
      }
      return step;
    });

  return {
    ...result,
    status: "planned",
    intent: `Campanha de reativação — inativos há ${days} dias com cupom ${discount}`,
    plan: {
      ...result.plan,
      intent: `Campanha de reativação — inativos há ${days} dias com cupom ${discount}`,
      steps,
    },
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}

/**
 * Campanha de reativação: clients.inactive → coupons.create.
 * Distribuir instâncias aos inativos filtrados NÃO é suportado pelas tools disponíveis.
 */
export function applyReactivationCampaignPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksReactivationCampaign(userPrompt)) {
    return result;
  }

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("clients.inactive") || !toolNames.has("coupons.create")) {
    return result;
  }

  const days = extractInactiveDaysFromPrompt(userPrompt) ?? 60;
  const discount = extractCouponDiscountHintFromPrompt(userPrompt) ?? "15%";

  if (
    result.status === "planned" &&
    result.plan?.steps.some((step) => step.toolName === "clients.inactive")
  ) {
    return fixReactivationPlan(result, days, discount);
  }

  const plan: Plan = {
    intent: `Campanha de reativação — inativos há ${days} dias com cupom ${discount}`,
    steps: [
      {
        id: "list-inactive",
        toolName: "clients.inactive",
        description: `Listar clientes inativos há ${days} dias`,
        parameters: { days },
        dependsOn: [],
        requiresConfirmation: false,
      },
      {
        id: "create-coupon",
        toolName: "coupons.create",
        description: `Criar cupom de reativação (${discount})`,
        parameters: {
          name: `Reativacao ${discount}`,
          benefitText: discount,
          type: "singleCode",
        },
        dependsOn: ["list-inactive"],
        requiresConfirmation: false,
      },
    ],
    risks: [],
    confirmationsRequired: [],
  };

  return {
    status: "planned",
    intent: plan.intent,
    plan,
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}
