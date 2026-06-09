/**
 * Formata nome de cupom para o padrão do CRM:
 * UPPERCASE, sem espaços/símbolos, palavras concatenadas.
 * Ex.: "Reativação 15%" → REATIVACAO15, "Volta sempre" → VOLTASEMPRE
 */
export function formatCouponName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "CUPOM";

  const withoutAccents = trimmed
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase();

  const percentMatch = withoutAccents.match(/(\d+)\s*%/);
  const digits = percentMatch?.[1] ?? "";

  const letters = withoutAccents.replace(/[^A-Z]/g, "");
  const formatted = digits ? `${letters}${digits}` : letters;

  return formatted || "CUPOM";
}
