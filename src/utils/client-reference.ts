export function promptAsksNeverUsedCoupon(userPrompt: string): boolean {
  return /\bnunca\s+usaram?\s+cupom|\bnunca\s+usou\s+cupom|\bsem\s+usar\s+cupom|\bn[aã]o\s+usaram?\s+cupom|\bnao\s+usaram?\s+cupom/i.test(
    userPrompt,
  );
}

export function promptAsksTopSpenders(userPrompt: string): boolean {
  return (
    /\bgastaram?\s+mais|\bmaior\s+gasto|\bmais\s+de\s+R?\$?\s*\d+|\bminSpent|\btop\s+spenders/i.test(
      userPrompt,
    ) || /\bR\$\s*\d+/i.test(userPrompt)
  );
}

export function extractMinSpentFromPrompt(userPrompt: string): number | null {
  const patterns = [
    /R\$\s*(\d+(?:[.,]\d+)?)/i,
    /(\d+(?:[.,]\d+)?)\s*reais/i,
    /mais\s+de\s+R?\$?\s*(\d+(?:[.,]\d+)?)/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) {
      return Math.floor(Number.parseFloat(match[1].replace(",", ".")));
    }
  }

  return null;
}

export function extractSpendingPeriod(
  userPrompt: string,
): "month" | "all" | undefined {
  if (/último\s+mês|ultimo\s+mes|no\s+mês|neste\s+mês|últimos?\s+30\s+dias/i.test(userPrompt)) {
    return "month";
  }
  if (/todo\s+o\s+per[ií]odo|sempre|total/i.test(userPrompt)) {
    return "all";
  }
  return undefined;
}

export function promptAsksTopSpendersWithoutCoupons(
  userPrompt: string,
): boolean {
  return promptAsksNeverUsedCoupon(userPrompt) && promptAsksTopSpenders(userPrompt);
}
