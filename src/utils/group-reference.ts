import { findBestFuzzyMatch } from "./list-matcher.js";

/** Nome ou rótulo do grupo citado no pedido (ex.: "grupo VIP" → VIP). */
export function extractTargetGroupHintFromPrompt(
  userPrompt: string,
): string | null {
  const quoted = userPrompt.match(/\bgrupo\s+["']([^"']+)["']/i);
  if (quoted?.[1]?.trim()) return quoted[1].trim();

  const multiWord = userPrompt.match(
    /\bgrupo\s+(?:de\s+)?([A-Za-zÀ-ÿ][\wÀ-ÿ\s]*?)(?=\s+(?:e\s+|para\s+|com\s+)|[.,!?]|$)/i,
  );
  if (multiWord?.[1]?.trim()) return multiWord[1].trim();

  const singleWord = userPrompt.match(/\bgrupo\s+([A-Za-zÀ-ÿ0-9]+)/i);
  if (singleWord?.[1]?.trim()) return singleWord[1].trim();

  return null;
}

/** @deprecated Use extractTargetGroupHintFromPrompt — mantido para compatibilidade interna. */
export function extractTargetGroupNameFromPrompt(
  userPrompt: string,
): string | null {
  const hint = extractTargetGroupHintFromPrompt(userPrompt);
  if (!hint) return null;

  return hint
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
}

/**
 * Localiza grupo por nome ou descrição.
 * Retorna null se nenhum grupo parecer claramente o citado no pedido.
 */
export function findGroupInList(
  items: unknown[],
  hint: string,
): Record<string, unknown> | null {
  return findBestFuzzyMatch(items, hint, {
    fields: [
      { path: "name", weight: 1, mode: "compact" },
      { path: "description", weight: 0.92, mode: "loose" },
    ],
    minScore: 70,
    minGap: 8,
  });
}

export function buildGroupIdBinding(
  listStepId: string,
  groupHint: string,
): string {
  const compact = groupHint
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]/g, "");

  return `{{steps.${listStepId}.data.items[?name=${compact || groupHint}].id}}`;
}
