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
        if (step && typeof step === "object" && "parameters" in step) {
          const params = (step as Record<string, unknown>).parameters;
          if (params && typeof params === "object") {
            for (const [key, value] of Object.entries(params)) {
              if (value === null) delete (params as Record<string, unknown>)[key];
            }
          }
        }
      }
    }
  }

  return normalized;
}
