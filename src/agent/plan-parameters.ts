import { formatCouponName } from "../utils/coupon-name.js";
import {
  isoDateFromTimestamp,
  resolveRelativeDateFromPrompt,
  resolveReservationStartFromPrompt,
} from "../utils/date-context.js";
import type { Plan } from "../types/plan.js";

export function normalizeStepParameters(
  toolName: string,
  parameters: Record<string, unknown>,
  userPrompt?: string,
): Record<string, unknown> {
  if (toolName === "coupons.create" && typeof parameters.name === "string") {
    return { ...parameters, name: formatCouponName(parameters.name) };
  }

  if (userPrompt) {
    const relativeDate = resolveRelativeDateFromPrompt(userPrompt);

    if (toolName === "reservations.availability" && relativeDate) {
      return { ...parameters, date: relativeDate };
    }

    if (toolName === "reservations.create") {
      const computedStart = resolveReservationStartFromPrompt(userPrompt);
      if (computedStart !== null) {
        return { ...parameters, start: computedStart };
      }

      if (
        relativeDate &&
        typeof parameters.start === "number" &&
        isoDateFromTimestamp(parameters.start) !== relativeDate
      ) {
        const { start: _removed, ...rest } = parameters;
        return rest;
      }
    }
  }

  return parameters;
}

export function normalizePlanParameters(plan: Plan, userPrompt?: string): Plan {
  return {
    ...plan,
    steps: plan.steps.map((step) => ({
      ...step,
      parameters: normalizeStepParameters(
        step.toolName,
        step.parameters,
        userPrompt,
      ),
    })),
  };
}
