import type { ExecutionResult } from "./executor.js";
import type { PlanResult } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";

export function buildAnalysisResponse(
  analysis: RequestAnalysisResult,
): string {
  const lines = [
    `Status: ${analysis.status}`,
    `Intenção: ${analysis.intent}`,
  ];

  if (analysis.relevantTools.length > 0) {
    lines.push(`Tools candidatas: ${analysis.relevantTools.join(", ")}`);
  }

  if (analysis.ambiguityReasons.length > 0) {
    lines.push(`Ambiguidades: ${analysis.ambiguityReasons.join("; ")}`);
  }

  if (analysis.missingInformation.length > 0) {
    lines.push(
      `Informações faltantes: ${analysis.missingInformation.join("; ")}`,
    );
  }

  if (analysis.destructiveOperations.length > 0) {
    lines.push(
      `Operações destrutivas: ${analysis.destructiveOperations.join(", ")}`,
    );
  }

  if (analysis.clarificationQuestion) {
    lines.push(`Pergunta: ${analysis.clarificationQuestion}`);
  }

  if (analysis.refusalReason) {
    lines.push(`Motivo da recusa: ${analysis.refusalReason}`);
  }

  return lines.join("\n");
}

export function buildPlanResponse(planResult: PlanResult): string {
  const lines = [
    `Status: ${planResult.status}`,
    `Intenção: ${planResult.intent}`,
  ];

  if (planResult.ambiguityReasons.length > 0) {
    lines.push(`Ambiguidades: ${planResult.ambiguityReasons.join("; ")}`);
  }

  if (planResult.missingInformation.length > 0) {
    lines.push(
      `Informações faltantes: ${planResult.missingInformation.join("; ")}`,
    );
  }

  if (planResult.clarificationQuestion) {
    lines.push(`Pergunta: ${planResult.clarificationQuestion}`);
  }

  if (planResult.refusalReason) {
    lines.push(`Motivo da recusa: ${planResult.refusalReason}`);
  }

  if (planResult.plan) {
    lines.push("", "Steps:");
    for (const step of planResult.plan.steps) {
      const bindings = step.parameterBindings
        ? ` | bindings: ${JSON.stringify(step.parameterBindings)}`
        : "";
      const params =
        Object.keys(step.parameters).length > 0
          ? ` | params: ${JSON.stringify(step.parameters)}`
          : "";
      lines.push(
        `  ${step.id}. ${step.toolName} — ${step.description}${params}${bindings}`,
      );
    }
    if (planResult.plan.confirmationsRequired.length > 0) {
      lines.push(
        `Confirmações necessárias: ${planResult.plan.confirmationsRequired.join(", ")}`,
      );
    }
  }

  return lines.join("\n");
}

export function buildExecutionResponse(results: ExecutionResult[]): string {
  return results
    .map((entry) => {
      const status = entry.result.success ? "sucesso" : "falha";
      const detail = entry.result.success
        ? JSON.stringify(entry.result.data)
        : entry.result.error;
      return `- ${entry.toolName} (${status}): ${detail}`;
    })
    .join("\n");
}
