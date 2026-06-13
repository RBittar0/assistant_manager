/** Mensagens de recusa voltadas ao operador — sem expor tools ou detalhes internos. */

const TECHNICAL_REFUSAL_PATTERN =
  /\b(tool|tools|cat[aá]logo|operationid|clients\.|coupons\.|reservations\.|orders\.|store\.|analytics\.|promotions\.|delivery\.|ifood\.)\b/i;

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** Pedidos que o assistente não cobre — retorna mensagem para o operador. */
export function getUnsupportedOperatorRequestReason(
  userPrompt: string,
): string | null {
  const text = normalizeForMatch(userPrompt);

  const mentionsMenu =
    /\b(cardapio|menu)\b/.test(text) || /\bprato\b/.test(text);
  const asksMenuRemoval =
    /\b(remov\w*|tir\w*|exclu\w*|saiu)\b/.test(text) && mentionsMenu;
  const asksCustomerOutreach =
    /\b(avis\w*|notific\w*|contact\w*|comunic\w*|mand\w+\s+mensagem)\b/.test(
      text,
    ) &&
    /\b(cliente|clientes|quem|pedido|pedidos)\b/.test(text);

  if (asksMenuRemoval && asksCustomerOutreach) {
    return (
      "Não tenho como alterar o cardápio nem entrar em contato com clientes sobre pedidos. " +
      "Essas ações não estão disponíveis neste assistente."
    );
  }

  if (asksMenuRemoval) {
    return (
      "Não tenho como alterar itens do cardápio. " +
      "Essa operação não está disponível neste assistente."
    );
  }

  if (asksCustomerOutreach && /\b(pedido|pedidos|prato)\b/.test(text)) {
    return (
      "Não tenho como entrar em contato com clientes sobre pedidos. " +
      "Essa operação não está disponível neste assistente."
    );
  }

  return null;
}

export function isTechnicalRefusalReason(reason: string): boolean {
  return TECHNICAL_REFUSAL_PATTERN.test(reason);
}

export function toOperatorRefusalMessage(
  userPrompt: string,
  refusalReason?: string,
): string {
  const inferred = getUnsupportedOperatorRequestReason(userPrompt);
  if (inferred) return inferred;

  if (refusalReason?.trim() && !isTechnicalRefusalReason(refusalReason)) {
    return refusalReason.trim();
  }

  return "Não consigo atender este pedido com as operações disponíveis no CRM.";
}
