/** Pedidos iFood aguardando confirmação (status PENDING). */
export function promptAsksIfoodPendingOrders(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return (
    /\bifood\b/.test(normalized) &&
    /\b(pendent\w*|aguardando|confirm\w*)\b/.test(normalized)
  );
}
