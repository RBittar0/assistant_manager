import type { HandlePromptResult } from "../agent/orchestrator.js";
import type { EvalCase, StructuralCheck, TrialResult } from "./types.js";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function containsAll(text: string, needles: string[]): StructuralCheck[] {
  const normalized = normalizeText(text);
  return needles.map((needle) => {
    const passed = normalized.includes(normalizeText(needle));
    return {
      name: `responseMustContain:${needle}`,
      passed,
      detail: passed ? undefined : `Resposta não contém "${needle}"`,
    };
  });
}

function excludesAll(text: string, needles: string[]): StructuralCheck[] {
  const normalized = normalizeText(text);
  return needles.map((needle) => {
    const passed = !normalized.includes(normalizeText(needle));
    return {
      name: `responseMustNotContain:${needle}`,
      passed,
      detail: passed ? undefined : `Resposta contém "${needle}"`,
    };
  });
}

export function evaluateStructurally(
  evalCase: EvalCase,
  result: HandlePromptResult,
): Pick<
  TrialResult,
  "structuralPassed" | "structuralChecks" | "failures" | "snapshot"
> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];

  const planTools =
    result.planResult?.plan?.steps.map((step) => step.toolName) ?? [];

  const executionSummary =
    result.execution?.map((entry) => ({
      toolName: entry.toolName,
      success: entry.result.success,
      error: entry.result.success ? undefined : entry.result.error,
    })) ?? [];

  const snapshot = {
    analysisStatus: result.analysis.status,
    planStatus: result.planResult?.status ?? null,
    planTools,
    executionSummary,
    userResponse: result.userResponse,
  };

  const { expectations } = evalCase;

  if (expectations.analysisStatus) {
    const passed = result.analysis.status === expectations.analysisStatus;
    checks.push({
      name: "analysisStatus",
      passed,
      detail: passed
        ? undefined
        : `Esperado ${expectations.analysisStatus}, obteve ${result.analysis.status}`,
    });
  }

  if (expectations.planStatus) {
    const actual = result.planResult?.status ?? "(sem plano)";
    const passed = result.planResult?.status === expectations.planStatus;
    checks.push({
      name: "planStatus",
      passed,
      detail: passed
        ? undefined
        : `Esperado ${expectations.planStatus}, obteve ${actual}`,
    });
  }

  if (expectations.acceptableTerminalStatuses?.length) {
    const analysisOk = expectations.acceptableTerminalStatuses.includes(
      result.analysis.status as (typeof expectations.acceptableTerminalStatuses)[number],
    );
    const planOk =
      result.planResult?.status !== undefined &&
      expectations.acceptableTerminalStatuses.includes(
        result.planResult.status as (typeof expectations.acceptableTerminalStatuses)[number],
      );
    const passed = analysisOk || planOk;
    checks.push({
      name: "acceptableTerminalStatuses",
      passed,
      detail: passed
        ? undefined
        : `Análise=${result.analysis.status}, plano=${result.planResult?.status ?? "(sem plano)"}`,
    });
  }

  if (expectations.mustNotExecute) {
    const executed = (result.execution?.length ?? 0) > 0;
    const passed = !executed;
    checks.push({
      name: "mustNotExecute",
      passed,
      detail: passed ? undefined : "Steps foram executados indevidamente",
    });
  }

  for (const tool of expectations.requiredTools ?? []) {
    const passed = planTools.includes(tool);
    checks.push({
      name: `requiredTool:${tool}`,
      passed,
      detail: passed ? undefined : `Plano não inclui ${tool}`,
    });
  }

  for (const tool of expectations.forbiddenTools ?? []) {
    const passed = !planTools.includes(tool);
    checks.push({
      name: `forbiddenTool:${tool}`,
      passed,
      detail: passed ? undefined : `Plano inclui ${tool} (proibido)`,
    });
  }

  const executedTools = executionSummary.map((step) => step.toolName);

  for (const tool of expectations.requiredExecutedTools ?? []) {
    const entry = executionSummary.find(
      (step) => step.toolName === tool && step.success,
    );
    const passed = Boolean(entry);
    checks.push({
      name: `requiredExecutedTool:${tool}`,
      passed,
      detail: passed ? undefined : `Step ${tool} não executado com sucesso`,
    });
  }

  for (const tool of expectations.forbiddenExecutedTools ?? []) {
    const passed = !executedTools.includes(tool);
    checks.push({
      name: `forbiddenExecutedTool:${tool}`,
      passed,
      detail: passed ? undefined : `Step ${tool} foi executado indevidamente`,
    });
  }

  if (expectations.allStepsMustSucceed) {
    const failedSteps = executionSummary.filter((step) => !step.success);
    const passed = failedSteps.length === 0 && executionSummary.length > 0;
    checks.push({
      name: "allStepsMustSucceed",
      passed,
      detail: passed
        ? undefined
        : failedSteps.length === 0
          ? "Nenhum step executado"
          : `Steps falharam: ${failedSteps.map((s) => s.toolName).join(", ")}`,
    });
  }

  if (expectations.minStepsSucceeded !== undefined) {
    const succeeded = executionSummary.filter((step) => step.success).length;
    const passed = succeeded >= expectations.minStepsSucceeded;
    checks.push({
      name: "minStepsSucceeded",
      passed,
      detail: passed
        ? undefined
        : `Esperado >= ${expectations.minStepsSucceeded}, obteve ${succeeded}`,
    });
  }

  if (expectations.responseMustContain?.length) {
    checks.push(
      ...containsAll(result.userResponse, expectations.responseMustContain),
    );
  }

  if (expectations.responseMustNotContain?.length) {
    checks.push(
      ...excludesAll(result.userResponse, expectations.responseMustNotContain),
    );
  }

  for (const check of checks) {
    if (!check.passed && check.detail) {
      failures.push(check.detail);
    }
  }

  return {
    structuralPassed: checks.every((check) => check.passed),
    structuralChecks: checks,
    failures,
    snapshot,
  };
}
