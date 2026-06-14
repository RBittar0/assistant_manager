/** Integrações e feature flags da loja. */
export function promptAsksStoreFeatures(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return (
    /\b(integra\w*|funcionalidades?|recursos?)\b/.test(normalized) &&
    /\b(loja|restaurante|ativ\w*)\b/.test(normalized)
  );
}
