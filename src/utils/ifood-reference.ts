/** Confirmação de pedido iFood (ação, não contagem). */
export function promptAsksIfoodConfirmOrder(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  if (!/\bifood\b/.test(normalized)) return false;
  if (/\b(reserva|reservas|mesa|agendamento)\b/.test(normalized)) return false;
  return (
    /\b(confirme|confirmar|quero\s+que\s+confirm)\w*/.test(normalized) &&
    /\bpedid\w*/.test(normalized)
  );
}

/** Contagem/consulta de pedidos iFood pendentes (somente leitura). */
export function promptAsksIfoodPendingOrders(userPrompt: string): boolean {
  if (promptAsksIfoodConfirmOrder(userPrompt)) return false;

  const normalized = userPrompt.toLowerCase();
  if (!/\bifood\b/.test(normalized)) return false;

  if (/\b(quantos?|quantidade|numero|número)\b/.test(normalized)) {
    return /\b(pendent\w*|aguardando|confirm\w*)\b/.test(normalized);
  }

  return (
    /\b(pendent\w*|aguardando)\b/.test(normalized) &&
    !/\b(confirme|confirmar|quero\s+que\s+confirm)\w*/.test(normalized)
  );
}

/** Detalhes do último ou mais recente pedido iFood. */
export function promptAsksIfoodLastOrderDetails(userPrompt: string): boolean {
  if (promptAsksIfoodConfirmOrder(userPrompt)) return false;

  const normalized = userPrompt.toLowerCase();
  return (
    /\bifood\b/.test(normalized) &&
    /\bpedid\w*/.test(normalized) &&
    /\b(ultim\w*|mais\s+recente|detalh\w*|informa\w*)\b/.test(normalized)
  );
}

/** Nome do cliente citado em pedido iFood (ex.: "pedido da Sofia"). */
export function extractIfoodCustomerNameFromPrompt(
  userPrompt: string,
): string | null {
  const patterns = [
    /\bpedid\w*\s+(?:do|da)\s+([A-Za-zÀ-ú]+)/i,
    /\b(?:do|da)\s+([A-Za-zÀ-ú]+)\s+no\s+ifood/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) {
      const name = match[1].trim();
      if (name.length > 1) return name;
    }
  }

  return null;
}

/** Pedido pendente mais recente (entre os PENDING). */
export function promptAsksLatestPendingIfoodOrder(userPrompt: string): boolean {
  if (!promptAsksIfoodConfirmOrder(userPrompt)) return false;
  return /\b(ultim\w*|mais\s+recente)\b/.test(userPrompt.toLowerCase());
}
