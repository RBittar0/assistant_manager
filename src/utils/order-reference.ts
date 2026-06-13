export function promptAsksDeliveryOrders(userPrompt: string): boolean {
  return (
    /\b(delivery|entrega)\b/i.test(userPrompt) &&
    /\b(pedidos?)\b/i.test(userPrompt)
  );
}

export function promptMentionsYesterday(userPrompt: string): boolean {
  return /\bontem\b/i.test(userPrompt);
}
