import type { Plan, PlanStep } from "../types/plan.js";
import {
  buildCouponIdBinding,
  extractCouponNameFromPrompt,
  normalizeCouponListStatus,
} from "../utils/coupon-reference.js";

function findListStepForDeactivate(
  deactivateStep: PlanStep,
  steps: PlanStep[],
): PlanStep | undefined {
  const listStep = steps.find(
    (step) =>
      step.toolName === "coupons.list" &&
      deactivateStep.dependsOn.includes(step.id),
  );
  if (listStep) return listStep;

  return steps.find((step) => step.toolName === "coupons.list");
}

/**
 * Ajusta plano para resolver cupom por nome via coupons.list + binding filtrado.
 */
export function applyCouponNameFromPrompt(
  plan: Plan,
  userPrompt: string,
): Plan {
  const couponName = extractCouponNameFromPrompt(userPrompt);
  if (!couponName) return plan;

  const steps = plan.steps.map((step) => {
    if (step.toolName === "coupons.list") {
      return {
        ...step,
        parameters: normalizeCouponListStatus(step.parameters),
      };
    }
    return step;
  });

  const createIndex = steps.findIndex(
    (step) => step.toolName === "coupons.create",
  );
  if (createIndex !== -1) {
    steps[createIndex] = {
      ...steps[createIndex],
      parameters: {
        ...steps[createIndex].parameters,
        name: couponName,
      },
    };
  }

  const deactivateIndex = steps.findIndex(
    (step) => step.toolName === "coupons.deactivate",
  );
  if (deactivateIndex === -1) return { ...plan, steps };

  const deactivateStep = steps[deactivateIndex];
  const listStep = findListStepForDeactivate(deactivateStep, steps);

  if (!listStep) {
    const listId = "list-coupons";
    const listStepNew: PlanStep = {
      id: listId,
      toolName: "coupons.list",
      description: `Listar cupons para localizar "${couponName}"`,
      parameters: {},
      dependsOn: [],
      requiresConfirmation: false,
    };

    const updatedDeactivate: PlanStep = {
      ...deactivateStep,
      parameters: {},
      parameterBindings: {
        ...deactivateStep.parameterBindings,
        id: buildCouponIdBinding(listId, couponName),
      },
      dependsOn: [...new Set([...deactivateStep.dependsOn, listId])],
    };

    return {
      ...plan,
      steps: [listStepNew, ...steps.filter((_, i) => i !== deactivateIndex), updatedDeactivate],
    };
  }

  steps[deactivateIndex] = {
    ...deactivateStep,
    parameters: Object.fromEntries(
      Object.entries(deactivateStep.parameters).filter(([key]) => key !== "id"),
    ),
    parameterBindings: {
      ...deactivateStep.parameterBindings,
      id: buildCouponIdBinding(listStep.id, couponName),
    },
    dependsOn: [...new Set([...deactivateStep.dependsOn, listStep.id])],
  };

  return { ...plan, steps };
}
