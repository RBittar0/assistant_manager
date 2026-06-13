import { formatCouponName } from "./coupon-name.js";

const COUPON_ID_PATTERN = /\bcpn_[a-z0-9]+\b/i;

const COUPON_NAME_STOP_WORDS = new Set([
  "de",
  "do",
  "da",
  "dos",
  "das",
  "o",
  "a",
  "e",
]);

function isUsableCouponName(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || COUPON_NAME_STOP_WORDS.has(trimmed.toLowerCase())) {
    return false;
  }
  if (/^\d+%?$/.test(trimmed)) return false;
  return formatCouponName(trimmed).length >= 2;
}

/**
 * Extrai percentual citado no pedido (ex.: "cupom de 66%" → 66%).
 */
export function extractCouponDiscountHintFromPrompt(
  userPrompt: string,
): string | null {
  const patterns = [
    /\bcupom\s+de\s+(\d+%)/i,
    /\bcupom\s+(?:com\s+)?(\d+%)\s+de\s+desconto/i,
    /\b(?:um\s+)?cupom\s+(?:de\s+)?(\d+%)/i,
    /\bdesconto\s+de\s+(\d+%)/i,
    /\b(\d+%)\s+de\s+desconto/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

/**
 * Extrai nome de cupom citado no pedido (não ID cpn_...).
 * Ex.: "desative o cupom TESTE15" → TESTE15
 */
export function extractCouponNameFromPrompt(userPrompt: string): string | null {
  if (COUPON_ID_PATTERN.test(userPrompt)) return null;

  const patterns = [
    /\bcupo[nm]s?\s+(?:chamado\s+)?["']([^"']+)["']/i,
    /\bcupo[nm]s?\s+de\s+([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\b(?:possuem?|tem|com)\s+(?:o\s+)?cupo[nm]s?\s+de\s+([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\binst[aâ]nci\w*[^?]{0,40}\bcupo[nm]s?\s+([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\bcri\w*\s+(?:um\s+)?cupo[nm]s?\s+(?:chamado\s+)?([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\bdesativ\w*\s+(?:o\s+)?cupo[nm]s?\s+([A-Za-z0-9][A-Za-z0-9%]*)/i,
    /\bcupo[nm]s?\s+(?:chamado\s+)?([A-Za-z0-9][A-Za-z0-9%]*)/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1] && isUsableCouponName(match[1])) {
      return formatCouponName(match[1]);
    }
  }

  return null;
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () =>
    Array<number>(cols).fill(0),
  );

  for (let i = 0; i < rows; i++) matrix[i]![0] = i;
  for (let j = 0; j < cols; j++) matrix[0]![j] = j;

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );
    }
  }

  return matrix[a.length]![b.length]!;
}

/** Localiza cupom na lista por nome exato, substring ou proximidade (typo). */
export function findCouponInList(
  items: unknown[],
  hint: string,
): Record<string, unknown> | null {
  const normalizedHint = formatCouponName(hint).toUpperCase();
  if (!normalizedHint) return null;

  let best: { item: Record<string, unknown>; score: number } | null = null;

  for (const raw of items) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.name !== "string") continue;

    const name = item.name.toUpperCase();
    if (name === normalizedHint) return item;
    if (name.includes(normalizedHint) || normalizedHint.includes(name)) {
      return item;
    }

    const distance = levenshtein(name, normalizedHint);
    const threshold = Math.max(name.length, normalizedHint.length) <= 8 ? 1 : 2;
    if (distance <= threshold && (!best || distance < best.score)) {
      best = { item, score: distance };
    }
  }

  return best?.item ?? null;
}

export function promptAsksCouponInstances(userPrompt: string): boolean {
  return /\binst[aâ]nci\w*\b/i.test(userPrompt) && /\bcupo[nm]s?\b/i.test(userPrompt);
}

export function promptAsksClientsWithCoupon(userPrompt: string): boolean {
  return (
    /\bcliente?s?\b/i.test(userPrompt) &&
    /\bcupo[nm]s?\b/i.test(userPrompt) &&
    /\b(?:possuem?|tem|com|receberam?|distribu)\w*/i.test(userPrompt)
  );
}

export function buildCouponIdBinding(
  listStepId: string,
  couponName: string,
): string {
  return `{{steps.${listStepId}.data.items[?name=${couponName}].id}}`;
}

export function buildCouponIdBindingByBenefitHint(
  listStepId: string,
  hint: string,
): string {
  return `{{steps.${listStepId}.data.items[?benefit.text~=${hint}].id}}`;
}

export function resolveCouponIdBinding(
  listStepId: string,
  userPrompt: string,
): string | null {
  const discountHint = extractCouponDiscountHintFromPrompt(userPrompt);
  if (discountHint) {
    return buildCouponIdBindingByBenefitHint(listStepId, discountHint);
  }

  const couponName = extractCouponNameFromPrompt(userPrompt);
  if (couponName) {
    return buildCouponIdBinding(listStepId, couponName);
  }

  return null;
}

export function promptAsksInactiveCoupons(userPrompt: string): boolean {
  return /\bcupons?\s+inativos?\b|\binativos?\s+cupons?\b|\bcupom\s+inativo\b|\bprocure\s+.*cupons?\s+inativos?\b/i.test(
    userPrompt,
  );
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

export function promptAsksReactivationCampaign(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return (
    /\b(campanha|reativ)\w*/.test(normalized) &&
    /\binativ\w*/.test(normalized) &&
    /\b(cupom|desconto|\d+%)/.test(normalized)
  );
}

/** Dias sem visita citados no pedido (ex.: "inativos há 60 dias"). */
export function extractInactiveDaysFromPrompt(userPrompt: string): number | null {
  const patterns = [
    /\binativ\w*[^.]{0,40}?\b(\d+)\s*dias?\b/i,
    /\bh[aá]\s*(\d+)\s*dias?\b/i,
    /\b(\d+)\s*dias?\s+(?:sem\s+visita|inativ)/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) {
      const days = Number.parseInt(match[1], 10);
      if (days > 0) return days;
    }
  }

  return null;
}
