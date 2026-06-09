import type { Plan } from "../types/plan.js";
import type { ToolExecutionResult } from "../types/tool.js";
import type { ToolRegistry } from "../tools/registry.js";
import { logger } from "../utils/logger.js";

export interface ExecutionResult {
  stepId: string;
  toolName: string;
  result: ToolExecutionResult;
}

export async function executePlan(
  plan: Plan,
  registry: ToolRegistry,
  confirmed = false,
): Promise<ExecutionResult[]> {
  const results: ExecutionResult[] = [];

  for (const step of plan.steps) {
    if (step.requiresConfirmation && !confirmed) {
      logger.warn("Skipping step pending confirmation", {
        stepId: step.id,
        toolName: step.toolName,
      });
      results.push({
        stepId: step.id,
        toolName: step.toolName,
        result: {
          success: false,
          error: "Confirmação explícita necessária antes da execução.",
        },
      });
      continue;
    }

    const tool = registry.getByName(step.toolName);
    if (!tool) {
      results.push({
        stepId: step.id,
        toolName: step.toolName,
        result: {
          success: false,
          error: `Tool não encontrada: ${step.toolName}`,
        },
      });
      continue;
    }

    const parsed = tool.inputSchema.safeParse(step.parameters);
    if (!parsed.success) {
      results.push({
        stepId: step.id,
        toolName: step.toolName,
        result: {
          success: false,
          error: parsed.error.message,
        },
      });
      continue;
    }

    logger.info("Executing tool", {
      stepId: step.id,
      toolName: step.toolName,
    });

    const result = await tool.execute(parsed.data);
    results.push({ stepId: step.id, toolName: step.toolName, result });
  }

  return results;
}
