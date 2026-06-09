import type { ExecutionResult } from "./executor.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";

export function buildAnalysisResponse(
  analysis: RequestAnalysisResult,
): string {
  const lines = [
    `Status: ${analysis.status}`,
    `Intenção: ${analysis.intent}`,
  ];

  if (analysis.relevantTools.length > 0) {
    lines.push(`Tools relevantes: ${analysis.relevantTools.join(", ")}`);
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
