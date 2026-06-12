import type { Plan, PlanStep } from "../types/plan.js";
import {
  extractCouponNameFromPrompt,
  normalizeCouponListStatus,
  promptAsksInactiveCoupons,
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

  if (!idBindingPreview && actionIndexes.length === 0) {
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
