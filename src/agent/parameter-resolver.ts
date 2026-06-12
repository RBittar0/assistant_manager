import type { ExecutionResult } from "./executor.js";

export interface StepResultContext {
  stepId: string;
  result: ExecutionResult["result"];
}

const BINDING_PATTERN = /^\{\{steps\.([^.}]+)(?:\.(.+))?\}\}$/;

export function isParameterBinding(value: unknown): value is string {
  return (
    typeof value === "string" && BINDING_PATTERN.test(value.trim())
  );
}

/**
 * Move valores {{steps...}} de parameters para parameterBindings.
 * O LLM às vezes coloca bindings no lugar errado.
 */
export function normalizeStepBindings<T extends {
  parameters: Record<string, unknown>;
  parameterBindings?: Record<string, string>;
}>(step: T): T {
  const parameters = { ...step.parameters };
  const bindings: Record<string, string> = { ...step.parameterBindings };

  for (const [key, value] of Object.entries(parameters)) {
    if (isParameterBinding(value)) {
      bindings[key] = value.trim();
      delete parameters[key];
    }
  }

  const parameterBindings =
    Object.keys(bindings).length > 0 ? bindings : step.parameterBindings;

  return { ...step, parameters, parameterBindings };
}

function getByPath(data: unknown, path: string): unknown {
  if (!path) return data;

  return path.split(".").reduce<unknown>((current, segment) => {
    if (current === null || current === undefined) return undefined;

    const filterMatch = segment.match(/^(\w+)\[\?(\w+)=([^\]]+)\]$/);
    if (filterMatch) {
      const [, key, field, rawValue] = filterMatch;
      const arr = (current as Record<string, unknown>)[key];
      if (!Array.isArray(arr)) return undefined;

      const expected = rawValue.trim().toUpperCase();
      return arr.find((item) => {
        if (!item || typeof item !== "object") return false;
        const actual = (item as Record<string, unknown>)[field];
        return (
          typeof actual === "string" && actual.toUpperCase() === expected
        );
      });
    }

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
  const { parameters: literals, parameterBindings: bindings } =
    normalizeStepBindings({ parameters, parameterBindings });

  const resolved = { ...literals };

  for (const [key, binding] of Object.entries(bindings ?? {})) {
    const value = resolveBinding(binding, context);
    if (value !== undefined) {
      resolved[key] = value;
    }
  }

  return resolved;
}
