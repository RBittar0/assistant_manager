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

  // Mantém letras e dígitos; remove espaços, acentos já normalizados e símbolos.
  // "TESTE15" → TESTE15 | "Reativação 15%" → REATIVACAO15 | "Volta sempre" → VOLTASEMPRE
  const formatted = withoutAccents.replace(/[^A-Z0-9]/g, "");

  return formatted || "CUPOM";
}
