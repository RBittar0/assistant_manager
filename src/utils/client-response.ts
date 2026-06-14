import type { ExecutionResult } from "../agent/executor.js";
import {
  extractEmailFromPrompt,
  promptAsksClientEmailUpdate,
} from "./client-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

/** Resposta determinística após atualização de e-mail do cliente. */
export function tryBuildClientEmailUpdateResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksClientEmailUpdate(userPrompt)) {
    return null;
  }

  const updateStep = execution.find(
    (entry) => entry.toolName === "clients.update" && entry.result.success,
  );
  if (!updateStep) return null;

  const newEmail = extractEmailFromPrompt(userPrompt);
  const data = asRecord(updateStep.result.data);
  const name = typeof data?.name === "string" ? data.name : "cliente";

  if (newEmail) {
    return `O e-mail de ${name} foi atualizado para ${newEmail}.`;
  }

  return `Os dados de ${name} foram atualizados com sucesso.`;
}
