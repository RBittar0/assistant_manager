import { formatCouponName } from "./coupon-name.js";

const COUPON_ID_PATTERN = /\bcpn_[a-z0-9]+\b/i;

/**
 * Extrai nome de cupom citado no pedido (não ID cpn_...).
 * Ex.: "desative o cupom TESTE15" → TESTE15
 */
export function extractCouponNameFromPrompt(userPrompt: string): string | null {
  if (COUPON_ID_PATTERN.test(userPrompt)) return null;

  const patterns = [
    /\bcupom\s+(?:chamado\s+)?["']([^"']+)["']/i,
    /\bcri\w*\s+(?:um\s+)?cupom\s+(?:chamado\s+)?([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\bdesativ\w*\s+(?:o\s+)?cupom\s+([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\bcupom\s+(?:chamado\s+)?([A-Za-z0-9][A-Za-z0-9%]*)/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) {
      return formatCouponName(match[1]);
    }
  }

  return null;
}

export function buildCouponIdBinding(listStepId: string, couponName: string): string {
  return `{{steps.${listStepId}.data.items[?name=${couponName}].id}}`;
}

const COUPON_STATUS_MAP: Record<string, string> = {
  ativo: "active",
  active: "active",
  inativo: "inactive",
  inactive: "inactive",
};

export function normalizeCouponListStatus(
  parameters: Record<string, unknown>,
): Record<string, unknown> {
  const normalized = { ...parameters };
  const status = normalized.status;

  if (typeof status !== "string") return normalized;

  const mapped = COUPON_STATUS_MAP[status.toLowerCase()];
  if (mapped) {
    normalized.status = mapped;
  } else {
    delete normalized.status;
  }

  return normalized;
}
