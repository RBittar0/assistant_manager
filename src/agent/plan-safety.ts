import type { Plan } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";

/**
 * Marca steps destrutivos com base em tool.metadata.destructive (x-destructive).
 * Fonte única de verdade — não depende de regex nem do LLM.
 */
export function applyDestructiveFlags(
  plan: Plan,
  tools: ToolMetadata[],
): Plan {
  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
  const destructiveTools: string[] = [];

  const steps = plan.steps.map((step) => {
    const isDestructive = toolMap.get(step.toolName)?.destructive === true;
    if (isDestructive) {
      destructiveTools.push(step.toolName);
    }
    return {
      ...step,
      requiresConfirmation: isDestructive,
    };
  });

  return {
    ...plan,
    steps,
    risks: [...new Set([...plan.risks, ...destructiveTools])],
    confirmationsRequired: destructiveTools,
  };
}

export function planRequiresConfirmation(plan: Plan): boolean {
  return plan.confirmationsRequired.length > 0;
}
