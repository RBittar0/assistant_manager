import { resolveRescheduleStartParameters } from "./reservation-plan.js";
import { formatCouponName } from "../utils/coupon-name.js";
import {
  isoDateFromTimestamp,
  resolveRelativeDateFromPrompt,
  resolveReservationStartFromPrompt,
} from "../utils/date-context.js";
import type { Plan } from "../types/plan.js";
import type { ToolExecutionResult } from "../types/tool.js";

type StepContext = Map<string, { stepId: string; result: ToolExecutionResult }>;

export function normalizeStepParameters(
  toolName: string,
  parameters: Record<string, unknown>,
  userPrompt?: string,
  context?: StepContext,
): Record<string, unknown> {
  if (toolName === "coupons.create" && typeof parameters.name === "string") {
    return { ...parameters, name: formatCouponName(parameters.name) };
  }

  let resolved = { ...parameters };

  if (toolName === "reservations.reschedule" && context) {
    resolved = resolveRescheduleStartParameters(resolved, context, userPrompt);
  }

  if (userPrompt) {
    const relativeDate = resolveRelativeDateFromPrompt(userPrompt);

    if (
      toolName === "reservations.availability" &&
      relativeDate &&
      resolved.date === undefined
    ) {
      resolved = { ...resolved, date: relativeDate };
    }

    if (toolName === "reservations.create") {
      const computedStart = resolveReservationStartFromPrompt(userPrompt);
      if (computedStart !== null) {
        resolved = { ...resolved, start: computedStart };
      } else if (
        relativeDate &&
        typeof resolved.start === "number" &&
        isoDateFromTimestamp(resolved.start) !== relativeDate
      ) {
        const { start: _removed, ...rest } = resolved;
        resolved = rest;
      }
    }
  }

  return resolved;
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
