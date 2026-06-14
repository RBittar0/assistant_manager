import type { Plan, PlanResult } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import { applyAnalyticsNoShowPlanFromPrompt } from "./analytics-plan.js";
import {
  applyCancelReservationPlanFromPrompt,
  applyClientEmailUpdatePlanFromPrompt,
  applyClientReservationLookupFromPrompt,
  applyConfirmReservationPlanFromPrompt,
  applyTopSpendersPlanFromPrompt,
} from "./client-plan.js";
import {
  applyCouponInstancesPlanFromPrompt,
  applyCouponNameFromPrompt,
  applyReactivationCampaignPlanFromPrompt,
  applyVipGroupCouponPlanFromPrompt,
} from "./coupon-plan.js";
import { applyIfoodConfirmPlanFromPrompt, applyIfoodPendingPlanFromPrompt } from "./ifood-plan.js";
import { applyLiteralIdsFromPrompt } from "./literal-ids.js";
import { applyDestructiveFlags } from "./plan-safety.js";
import {
  applyAvailabilityCheckPlanFromPrompt,
  applyCreateReservationPlanFromPrompt,
  applyRescheduleReservationPlanFromPrompt,
  applyStoreWideReservationsPlanFromPrompt,
} from "./reservation-plan.js";
import { applyStoreFeaturesPlanFromPrompt } from "./store-plan.js";

export interface PlanAugmentContext {
  userPrompt: string;
  tools: ToolMetadata[];
}

/** Transforma PlanResult (pode substituir o plano inteiro quando o prompt casa). */
export type PlanResultAugmenter = (
  result: PlanResult,
  context: PlanAugmentContext,
) => PlanResult;

/** Ajusta um Plan já planejado (steps, bindings, flags). */
export type PlanAugmenter = (plan: Plan, context: PlanAugmentContext) => Plan;

type LegacyPlanResultAugmenter = (
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
) => PlanResult;

function bindPlanResultAugmenter(
  augmenter: LegacyPlanResultAugmenter,
): PlanResultAugmenter {
  return (result, { userPrompt, tools }) =>
    augmenter(result, userPrompt, tools);
}

/**
 * Ordem importa: o primeiro augmenter vê o resultado do LLM; cada um pode
 * enriquecer ou substituir o plano antes do próximo.
 */
const PLAN_RESULT_AUGMENTERS: PlanResultAugmenter[] = [
  bindPlanResultAugmenter(applyClientReservationLookupFromPrompt),
  bindPlanResultAugmenter(applyClientEmailUpdatePlanFromPrompt),
  bindPlanResultAugmenter(applyConfirmReservationPlanFromPrompt),
  bindPlanResultAugmenter(applyCancelReservationPlanFromPrompt),
  bindPlanResultAugmenter(applyCreateReservationPlanFromPrompt),
  bindPlanResultAugmenter(applyRescheduleReservationPlanFromPrompt),
  bindPlanResultAugmenter(applyAvailabilityCheckPlanFromPrompt),
  bindPlanResultAugmenter(applyStoreWideReservationsPlanFromPrompt),
  bindPlanResultAugmenter(applyReactivationCampaignPlanFromPrompt),
  bindPlanResultAugmenter(applyVipGroupCouponPlanFromPrompt),
  bindPlanResultAugmenter(applyCouponInstancesPlanFromPrompt),
  bindPlanResultAugmenter(applyIfoodConfirmPlanFromPrompt),
  bindPlanResultAugmenter(applyIfoodPendingPlanFromPrompt),
  bindPlanResultAugmenter(applyAnalyticsNoShowPlanFromPrompt),
  bindPlanResultAugmenter(applyStoreFeaturesPlanFromPrompt),
];

const PLAN_AUGMENTERS: PlanAugmenter[] = [
  (plan, { userPrompt, tools }) =>
    applyLiteralIdsFromPrompt(plan, userPrompt, tools),
  (plan, { userPrompt }) => applyCouponNameFromPrompt(plan, userPrompt),
  (plan, { userPrompt }) => applyTopSpendersPlanFromPrompt(plan, userPrompt),
  (plan, { tools }) => applyDestructiveFlags(plan, tools),
];

export function runPlanResultAugmenters(
  result: PlanResult,
  context: PlanAugmentContext,
): PlanResult {
  return PLAN_RESULT_AUGMENTERS.reduce(
    (current, augment) => augment(current, context),
    result,
  );
}

export function runPlanAugmenters(
  plan: Plan,
  context: PlanAugmentContext,
): Plan {
  return PLAN_AUGMENTERS.reduce(
    (current, augment) => augment(current, context),
    plan,
  );
}
