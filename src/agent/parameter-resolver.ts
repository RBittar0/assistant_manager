import type { ExecutionResult } from "./executor.js";

import { findCouponInList } from "../utils/coupon-reference.js";
import { findGroupInList } from "../utils/group-reference.js";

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

function splitPath(path: string): string[] {
  const segments: string[] = [];
  let current = "";
  let bracketDepth = 0;

  for (const char of path) {
    if (char === "[") bracketDepth++;
    if (char === "]") bracketDepth--;
    if (char === "." && bracketDepth === 0) {
      if (current) segments.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  if (current) segments.push(current);
  return segments;
}

function normalizeFilterValue(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function getFieldValue(obj: unknown, fieldPath: string): unknown {
  return fieldPath.split(".").reduce<unknown>((current, key) => {
    if (current === null || current === undefined) return undefined;
    if (typeof current === "object") {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function matchFilterItem(
  item: unknown,
  fieldPath: string,
  expected: string,
  mode: "exact" | "contains",
): boolean {
  const actual = getFieldValue(item, fieldPath);
  if (typeof actual !== "string") return false;

  if (mode === "contains") {
    return actual.toUpperCase().includes(expected.toUpperCase());
  }

  return actual.toUpperCase() === expected.toUpperCase();
}

function getByPath(data: unknown, path: string): unknown {
  if (!path) return data;

  return splitPath(path).reduce<unknown>((current, segment) => {
    if (current === null || current === undefined) return undefined;

    const containsMatch = segment.match(/^(\w+)\[\?([\w.]+)~=(.+)\]$/);
    if (containsMatch) {
      const [, key, fieldPath, rawValue] = containsMatch;
      const arr = (current as Record<string, unknown>)[key];
      if (!Array.isArray(arr)) return undefined;

      const expected = normalizeFilterValue(rawValue);
      return arr.find((item) =>
        matchFilterItem(item, fieldPath, expected, "contains"),
      );
    }

    const filterMatch = segment.match(/^(\w+)\[\?([\w.]+)=(.+)\]$/);
    if (filterMatch) {
      const [, key, fieldPath, rawValue] = filterMatch;
      const arr = (current as Record<string, unknown>)[key];
      if (!Array.isArray(arr)) return undefined;

      const expected = normalizeFilterValue(rawValue);
      const exact = arr.find((item) =>
        matchFilterItem(item, fieldPath, expected, "exact"),
      );
      if (exact) return exact;

      if (fieldPath === "name") {
        const couponMatch = findCouponInList(arr, expected);
        if (couponMatch) return couponMatch;

        const groupMatch = findGroupInList(arr, expected);
        if (groupMatch) return groupMatch;
      }

      if (fieldPath === "description") {
        const groupMatch = findGroupInList(arr, expected);
        if (groupMatch) return groupMatch;
      }

      return undefined;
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

function deepResolveBindings(
  value: unknown,
  context: Map<string, StepResultContext>,
  unresolved: string[],
): unknown {
  if (isParameterBinding(value)) {
    const resolved = resolveBinding(value, context);
    if (resolved === undefined) {
      unresolved.push(String(value));
    }
    return resolved;
  }

  if (Array.isArray(value)) {
    return value.map((item) => deepResolveBindings(item, context, unresolved));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nested]) => [
        key,
        deepResolveBindings(nested, context, unresolved),
      ]),
    );
  }

  return value;
}

export function resolveStepParameters(
  parameters: Record<string, unknown>,
  parameterBindings: Record<string, string> | undefined,
  context: Map<string, StepResultContext>,
): Record<string, unknown> {
  const { parameters: literals, parameterBindings: bindings } =
    normalizeStepBindings({ parameters, parameterBindings });

  const unresolvedBindings: string[] = [];
  const resolved = { ...literals };

  for (const [key, binding] of Object.entries(bindings ?? {})) {
    const value = resolveBinding(binding, context);
    if (value === undefined) {
      unresolvedBindings.push(key);
      continue;
    }
    resolved[key] = value;
  }

  for (const [key, value] of Object.entries(resolved)) {
    if (bindings && key in bindings) continue;
    resolved[key] = deepResolveBindings(value, context, unresolvedBindings);
  }

  if (unresolvedBindings.length > 0) {
    (resolved as Record<string, unknown>).__unresolvedBindings =
      unresolvedBindings;
  }

  return resolved;
}
