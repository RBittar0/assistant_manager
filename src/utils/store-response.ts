import type { ExecutionResult } from "../agent/executor.js";
import { promptAsksStoreFeatures } from "./store-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

const FEATURE_LABELS: Record<string, string> = {
  reservations: "reservas",
  delivery: "delivery",
  ifoodIntegration: "integração iFood",
  whatsappAI: "WhatsApp com IA",
  coupons: "cupons",
  campaigns: "campanhas",
};

/** Resposta determinística para funcionalidades ativas da loja. */
export function tryBuildStoreFeaturesResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksStoreFeatures(userPrompt)) return null;

  const featuresStep = execution.find(
    (entry) => entry.toolName === "store.features" && entry.result.success,
  );
  if (!featuresStep) return null;

  const data = asRecord(featuresStep.result.data);
  if (!data) return null;

  const active = Object.entries(data)
    .filter(([key, value]) => key !== "storeId" && value === true)
    .map(([key]) => FEATURE_LABELS[key] ?? key);

  if (active.length === 0) {
    return "Nenhuma integração ou funcionalidade está ativa na loja no momento.";
  }

  return `Funcionalidades ativas na loja: ${active.join(", ")}.`;
}
