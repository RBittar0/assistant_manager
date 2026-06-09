import { formatCouponName } from "../utils/coupon-name.js";
import type { Plan } from "../types/plan.js";

export function normalizeStepParameters(
  toolName: string,
  parameters: Record<string, unknown>,
): Record<string, unknown> {
  if (toolName === "coupons.create" && typeof parameters.name === "string") {
    return { ...parameters, name: formatCouponName(parameters.name) };
  }

  return parameters;
}

export function normalizePlanParameters(plan: Plan): Plan {
  return {
    ...plan,
    steps: plan.steps.map((step) => ({
      ...step,
      parameters: normalizeStepParameters(step.toolName, step.parameters),
    })),
  };
}
