import { normalizeStepParameters } from "./plan-parameters.js";
import { pickNextReservationListData } from "./reservation-plan.js";
import { resolveStepParameters } from "./parameter-resolver.js";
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
  userPrompt?: string,
): Promise<ExecutionResult[]> {
  const results: ExecutionResult[] = [];
  const context = new Map<
    string,
    { stepId: string; result: ToolExecutionResult }
  >();

  const completed = new Set<string>();

  while (completed.size < plan.steps.length) {
    const readySteps = plan.steps.filter(
      (step) =>
        !completed.has(step.id) &&
        step.dependsOn.every((dependency) => completed.has(dependency)),
    );

    if (readySteps.length === 0) {
      logger.error("Deadlock no plano — dependências não satisfeitas", {
        completed: [...completed],
      });
      break;
    }

    for (const step of readySteps) {
      const result = await executeStep(step, registry, context, confirmed, userPrompt);
      results.push(result);
      context.set(step.id, { stepId: step.id, result: result.result });
      completed.add(step.id);
    }
  }

  return results;
}

async function executeStep(
  step: Plan["steps"][number],
  registry: ToolRegistry,
  context: Map<string, { stepId: string; result: ToolExecutionResult }>,
  confirmed: boolean,
  userPrompt?: string,
): Promise<ExecutionResult> {
  const tool = registry.getByName(step.toolName);
  const isDestructive = tool?.metadata.destructive === true;

  if (isDestructive && !confirmed) {
    logger.warn("Step destrutivo pendente de confirmação", {
      stepId: step.id,
      toolName: step.toolName,
    });
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: "Operação destrutiva não aprovada pelo consenso.",
      },
    };
  }

  for (const dependency of step.dependsOn) {
    const dep = context.get(dependency);
    if (!dep?.result.success) {
      return {
        stepId: step.id,
        toolName: step.toolName,
        result: {
          success: false,
          error: `Dependência "${dependency}" falhou ou não foi executada.`,
        },
      };
    }
  }

  if (!tool) {
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: `Tool não encontrada: ${step.toolName}`,
      },
    };
  }

  const resolvedParameters = normalizeStepParameters(
    step.toolName,
    resolveStepParameters(
      step.parameters,
      step.parameterBindings,
      context,
    ),
    userPrompt,
    context,
  );

  const unresolvedBindings = resolvedParameters.__unresolvedBindings;
  if (Array.isArray(unresolvedBindings) && unresolvedBindings.length > 0) {
    delete resolvedParameters.__unresolvedBindings;
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: `Parâmetro(s) não resolvido(s) a partir de steps anteriores: ${unresolvedBindings.join(", ")}.`,
      },
    };
  }

  const parsed = tool.inputSchema.safeParse(resolvedParameters);
  if (!parsed.success) {
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        success: false,
        error: parsed.error.message,
      },
    };
  }

  logger.info("Executando tool", {
    stepId: step.id,
    toolName: step.toolName,
    dependsOn: step.dependsOn,
    description: step.description,
  });

  const result = await tool.execute(parsed.data);

  if (step.parameters.__pickNextReservation === true && result.success) {
    return {
      stepId: step.id,
      toolName: step.toolName,
      result: {
        ...result,
        data: pickNextReservationListData(result.data),
      },
    };
  }

  return { stepId: step.id, toolName: step.toolName, result };
}
