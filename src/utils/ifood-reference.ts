/** Pedidos iFood aguardando confirmação (status PENDING). */
export function promptAsksIfoodPendingOrders(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return (
    /\bifood\b/.test(normalized) &&
    /\b(pendent\w*|aguardando|confirm\w*)\b/.test(normalized)
  );
}

/** Detalhes do último ou mais recente pedido iFood. */
export function promptAsksIfoodLastOrderDetails(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return (
    /\bifood\b/.test(normalized) &&
    /\bpedid\w*/.test(normalized) &&
    /\b(ultim\w*|mais\s+recente|detalh\w*|informa\w*)\b/.test(normalized)
  );
}
