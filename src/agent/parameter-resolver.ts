import type { ExecutionResult } from "./executor.js";

export interface StepResultContext {
  stepId: string;
  result: ExecutionResult["result"];
}

const BINDING_PATTERN = /^\{\{steps\.([^.}]+)(?:\.(.+))?\}\}$/;

function getByPath(data: unknown, path: string): unknown {
  if (!path) return data;

  return path.split(".").reduce<unknown>((current, segment) => {
    if (current === null || current === undefined) return undefined;

    const arrayMatch = segment.match(/^(\w+)\[(\d+)\]$/);
    if (arrayMatch) {
      const [, key, index] = arrayMatch;
      const value = (current as Record<string, unknown>)[key];
      if (!Array.isArray(value)) return undefined;
      return value[Number(index)];
    }

    if (typeof current === "object") {
      return (current as Record<string, unknown>)[segment];
    }

    return undefined;
  }, data);
}

function resolveBinding(
  binding: string,
  context: Map<string, StepResultContext>,
): unknown {
  const match = BINDING_PATTERN.exec(binding.trim());
  if (!match) return binding;

  const [, stepId, path = "data"] = match;
  const step = context.get(stepId);
  if (!step?.result.success) return undefined;

  const root = { data: step.result.data };
  return getByPath(root, path);
}

export function resolveStepParameters(
  parameters: Record<string, unknown>,
  parameterBindings: Record<string, string> | undefined,
  context: Map<string, StepResultContext>,
): Record<string, unknown> {
  const resolved = { ...parameters };

  if (!parameterBindings) return resolved;

  for (const [key, binding] of Object.entries(parameterBindings)) {
    const value = resolveBinding(binding, context);
    if (value !== undefined) {
      resolved[key] = value;
    }
  }

  return resolved;
}
