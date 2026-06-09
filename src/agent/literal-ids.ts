import type { Plan, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";

const RESOURCE_ID_PATTERN = /\b(cpn|cli|grp|res|ord)_[a-z0-9]+\b/gi;

const PREFIX_FIELDS: Record<string, string[]> = {
  cpn: ["id", "couponId"],
  cli: ["id", "clientId"],
  grp: ["groupId"],
  res: ["id", "reservationId"],
  ord: ["id", "orderId"],
};

const LOOKUP_TOOLS = new Set([
  "coupons.list",
  "clients.search",
  "clients.list",
  "reservations.list",
]);

export function extractResourceIds(userPrompt: string): Map<string, string> {
  const ids = new Map<string, string>();

  for (const match of userPrompt.matchAll(RESOURCE_ID_PATTERN)) {
    const full = match[0];
    const prefix = full.split("_")[0]?.toLowerCase();
    if (prefix && !ids.has(prefix)) {
      ids.set(prefix, full);
    }
  }

  return ids;
}

function bindingReferencesStep(binding: string, stepId: string): boolean {
  return binding.includes(`steps.${stepId}.`);
}

function applyIdsToStep(
  step: PlanStep,
  tool: ToolMetadata | undefined,
  ids: Map<string, string>,
): PlanStep {
  if (ids.size === 0 || !tool) return step;

  const parameters = { ...step.parameters };
  const bindings = { ...step.parameterBindings };
  const inputFields = new Set(tool.inputFields.map((field) => field.name));

  for (const [prefix, resourceId] of ids) {
    for (const field of PREFIX_FIELDS[prefix] ?? []) {
      if (!inputFields.has(field)) continue;
      parameters[field] = resourceId;
      delete bindings[field];
    }
  }

  const parameterBindings =
    Object.keys(bindings).length > 0 ? bindings : undefined;

  return { ...step, parameters, parameterBindings };
}

function cleanupDependsOn(steps: PlanStep[]): PlanStep[] {
  const stepIds = new Set(steps.map((step) => step.id));

  return steps.map((step) => {
    const validDeps = step.dependsOn.filter((depId) => stepIds.has(depId));

    if (!step.parameterBindings) {
      return { ...step, dependsOn: [] };
    }

    const neededDeps = validDeps.filter((depId) =>
      Object.values(step.parameterBindings!).some((binding) =>
        bindingReferencesStep(binding, depId),
      ),
    );

    return { ...step, dependsOn: neededDeps };
  });
}

function pruneOrphanLookupSteps(steps: PlanStep[]): PlanStep[] {
  let remaining = [...steps];

  let changed = true;
  while (changed) {
    changed = false;
    const keptIds = new Set(remaining.map((step) => step.id));

    for (let index = remaining.length - 1; index >= 0; index--) {
      const step = remaining[index];
      if (!LOOKUP_TOOLS.has(step.toolName)) continue;

      const isDependedOn = remaining.some(
        (other) =>
          other.id !== step.id && other.dependsOn.includes(step.id),
      );

      if (!isDependedOn) {
        remaining = remaining.filter((_, i) => i !== index);
        remaining = remaining.map((other) => ({
          ...other,
          dependsOn: other.dependsOn.filter((depId) => depId !== step.id),
        }));
        changed = true;
        break;
      }
    }

    if (!changed) {
      for (const step of remaining) {
        step.dependsOn = step.dependsOn.filter((depId) => keptIds.has(depId));
      }
    }
  }

  return remaining;
}

/**
 * Quando o operador informa IDs explícitos (cpn_..., cli_...), usa literais
 * nos parameters e remove steps de lookup desnecessários.
 */
export function applyLiteralIdsFromPrompt(
  plan: Plan,
  userPrompt: string,
  tools: ToolMetadata[],
): Plan {
  const ids = extractResourceIds(userPrompt);
  if (ids.size === 0) return plan;

  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));

  let steps = plan.steps.map((step) =>
    applyIdsToStep(step, toolMap.get(step.toolName), ids),
  );

  steps = cleanupDependsOn(steps);
  steps = pruneOrphanLookupSteps(steps);

  if (steps.length === 0) return plan;

  return { ...plan, steps };
}

export function promptHasLiteralId(
  userPrompt: string,
  prefix: string,
): boolean {
  return extractResourceIds(userPrompt).has(prefix);
}
