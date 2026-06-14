const CLIENT_ID_PATTERN = /\bcli_[a-z0-9]+\b/i;

/** Nomes comuns sem acento → forma usada na busca da API */
const PT_FIRST_NAME_ACCENTS: Record<string, string> = {
  joao: "João",
  jose: "José",
  maria: "Maria",
  ana: "Ana",
  pedro: "Pedro",
  paulo: "Paulo",
  lucas: "Lucas",
  marcos: "Marcos",
  renata: "Renata",
  camila: "Camila",
};

export function normalizeClientSearchName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;

  const parts = trimmed.split(/\s+/);
  const normalized = parts.map((part) => {
    const key = part
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "");
    return PT_FIRST_NAME_ACCENTS[key] ?? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
  });

  return normalized.join(" ");
}

/**
 * Extrai nome de cliente citado no pedido (não ID cli_...).
 * Ex.: "o joao possui agendamento?" → João
 */
export function extractClientNameFromPrompt(userPrompt: string): string | null {
  if (CLIENT_ID_PATTERN.test(userPrompt)) return null;

  const patterns = [
    /\bcliente\s+chamad[oa]\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*?)(?=\s+com\b|[,.]|\s+com\s+o\s+)/i,
    /\b(?:a\s+)?(?:reserva|agendamento|agendamentos|reservas)\s+(?:do|da|de)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /\b(?:quando|qual)\s+(?:é|e)\s+(?:a\s+)?(?:reserva|agendamento)\s+(?:do|da|de)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /\b(?:crie|cria|criar|agende|agendar)\s+(?:um\s+|uma\s+|a\s+)?(?:agendamento|reserva)\s+(?:para|pra|pro)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /\b(?:agendamento|reserva)\s+(?:para|pra|pro)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /,\s*(?:pro|pra|para)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /\b(?:para|pra|pro)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)\s*,/i,
    /\b(?:reagend\w*|remarc\w*|alter\w*)\s+(?:a\s+)?(?:reserva|agendamento)\s+(?:do|da)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)/i,
    /\breserva\s+(?:do|da)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)*)\s+da\b/i,
    /\b(?:confirma|confirmar)\s+(?:a\s+)?reserva\s+(?:do|da)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)/i,
    /\breserva\s+(?:do|da)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)\s+(?:para|pra)\b/i,
    /\b(?:do|da)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)\s+(?:para|pra)\s+amanh/i,
    /\b(?:o|a)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)\s+(?:possui|tem|possuem|tinha)\b/i,
    /\bcliente\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)/i,
    /\b(?:do|da)\s+([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)\s+(?:agendamento|reserva)/i,
    /\b([A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú]+)?)\s+(?:possui|tem)\s+(?:algum\s+)?(?:agendamento|reserva)/i,
  ];

  const stopWords = new Set(["algum", "alguma", "o", "a", "e", "reserva", "reservas", "chamado", "chamada"]);
  const trailingStopWords = new Set([
    "para",
    "pra",
    "pro",
    "na",
    "no",
    "em",
    "de",
    "do",
    "da",
    "amanha",
    "amanhã",
    "hoje",
    "ontem",
    "com",
    "telefone",
    "numero",
    "número",
    "celular",
    "fone",
    "sexta",
    "segunda",
    "terca",
    "terça",
    "quarta",
    "quinta",
    "sabado",
    "sábado",
    "domingo",
    "proxima",
    "próxima",
    "proximo",
    "próximo",
    "feira",
  ]);

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) {
      const words = match[1].trim().split(/\s+/);
      const kept: string[] = [];
      for (const word of words) {
        const key = word
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{M}/gu, "");
        if (trailingStopWords.has(key)) break;
        kept.push(word);
      }
      const raw = kept.join(" ").trim();
      if (!raw || stopWords.has(raw.toLowerCase())) continue;
      return normalizeClientSearchName(raw);
    }
  }

  return null;
}

const PHONE_PATTERN = /\b(\d{10,13})\b/;
const EMAIL_PATTERN = /\b[\w.+-]+@[\w.-]+\.\w+\b/;

/** Telefone citado no pedido (ex.: 5511983384128). */
export function extractPhoneFromPrompt(userPrompt: string): string | null {
  const match = userPrompt.match(PHONE_PATTERN);
  return match?.[1] ?? null;
}

/** E-mail citado no pedido. */
export function extractEmailFromPrompt(userPrompt: string): string | null {
  const match = userPrompt.match(EMAIL_PATTERN);
  return match?.[0] ?? null;
}

/** Atualizar e-mail de cliente identificado por telefone ou nome. */
export function promptAsksClientEmailUpdate(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  if (!/\b(email|e-mail)\b/.test(normalized)) return false;
  if (!/\b(atualiz|troc|alter)\w*/.test(normalized)) return false;
  return Boolean(extractPhoneFromPrompt(userPrompt) || extractClientNameFromPrompt(userPrompt));
}

export function promptAsksConfirmReservation(userPrompt: string): boolean {
  return (
    /\bconfirm\w*\b/i.test(userPrompt) &&
    /\b(reserva|reservas|agendamento)\b/i.test(userPrompt)
  );
}

export function promptAsksClientReservations(userPrompt: string): boolean {
  if (promptAsksConfirmReservation(userPrompt)) return false;

  if (/\b(cancel\w*|desist\w*)\b/i.test(userPrompt)) return false;

  if (!/\b(agendamento|agendamentos|reserva|reservas)\b/i.test(userPrompt)) {
    return false;
  }

  if (extractClientNameFromPrompt(userPrompt) !== null) {
    return true;
  }

  return (
    /\b(?:quando|qual\s+(?:a\s+)?data|que\s+horas?|quais?\s+(?:as\s+)?reservas?)\b/i.test(
      userPrompt,
    ) && /\b(?:do|da|de)\s+[A-Za-zÀ-ú]/i.test(userPrompt)
  );
}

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
