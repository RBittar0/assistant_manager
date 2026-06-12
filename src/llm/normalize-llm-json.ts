import { isParameterBinding } from "../agent/parameter-resolver.js";
import { normalizeMissingInformation } from "../utils/clarification-response.js";

function normalizeDependsOn(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  if (typeof value === "string" && value.length > 0) {
    return [value];
  }
  return [];
}

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  if (typeof value === "string" && value.length > 0) {
    return [value];
  }
  return [];
}

function normalizeMissingInformationArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return normalizeMissingInformation(value);
  }
  return normalizeStringArray(value);
}

function normalizePlanStep(step: Record<string, unknown>): void {
  hoistBindingsFromParameters(step);
  step.dependsOn = normalizeDependsOn(step.dependsOn);
}

function hoistBindingsFromParameters(step: Record<string, unknown>): void {
  const params = step.parameters;
  if (!params || typeof params !== "object") return;

  const bindings: Record<string, string> =
    step.parameterBindings && typeof step.parameterBindings === "object"
      ? { ...(step.parameterBindings as Record<string, string>) }
      : {};

  for (const [key, value] of Object.entries(params)) {
    if (value === null) {
      delete (params as Record<string, unknown>)[key];
      continue;
    }
    if (isParameterBinding(value)) {
      bindings[key] = value.trim();
      delete (params as Record<string, unknown>)[key];
    }
  }

  if (Object.keys(bindings).length > 0) {
    step.parameterBindings = bindings;
  }
}

export function normalizeLlmObject(raw: Record<string, unknown>): Record<string, unknown> {
  const normalized = { ...raw };

  if (normalized.status === undefined && typeof normalized.classification === "string") {
    normalized.status = normalized.classification;
  }

  if (normalized.status === "requires_confirmation") {
    normalized.status = "ready";
  }

  if (normalized.clarificationQuestion === null || normalized.clarificationQuestion === "") {
    delete normalized.clarificationQuestion;
  }

  if (normalized.refusalReason === null || normalized.refusalReason === "") {
    delete normalized.refusalReason;
  }

  if (normalized.ambiguityReasons === undefined) {
    normalized.ambiguityReasons = [];
  }

  if (normalized.missingInformation === undefined) {
    normalized.missingInformation = [];
  } else {
    normalized.missingInformation = normalizeMissingInformationArray(
      normalized.missingInformation,
    );
  }

  if (normalized.destructiveOperations === undefined) {
    normalized.destructiveOperations = [];
  }

  if (normalized.relevantTools === undefined) {
    normalized.relevantTools = [];
  }

  if (typeof normalized.intent !== "string" || normalized.intent.length === 0) {
    normalized.intent = "atender solicitação operacional do CRM";
  }

  if (Array.isArray(normalized.plan)) {
    const steps = normalized.plan;
    if (steps.length === 0) {
      delete normalized.plan;
      if (normalized.status === "planned") {
        normalized.status = "needs_clarification";
      }
    } else {
      for (const step of steps) {
        if (step && typeof step === "object") {
          normalizePlanStep(step as Record<string, unknown>);
        }
      }
      normalized.plan = {
        intent: typeof normalized.intent === "string" ? normalized.intent : "executar pedido",
        steps,
        risks: [],
        confirmationsRequired: [],
      };
    }
  }

  if (normalized.plan === null) {
    delete normalized.plan;
  }

  if (
    normalized.plan &&
    typeof normalized.plan === "object" &&
    !Array.isArray(normalized.plan)
  ) {
    const plan = normalized.plan as Record<string, unknown>;
    if (typeof plan.intent !== "string" && typeof normalized.intent === "string") {
      plan.intent = normalized.intent;
    }
    if (Array.isArray(plan.steps)) {
      for (const step of plan.steps) {
        if (step && typeof step === "object") {
          normalizePlanStep(step as Record<string, unknown>);
        }
      }
    }
  }

  return normalized;
}
