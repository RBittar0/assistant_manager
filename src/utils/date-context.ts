const TIMEZONE = "America/Sao_Paulo";

export const WEEKDAYS_PT = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
] as const;

const WEEKDAY_SHORT_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const WEEKDAY_PATTERNS: { index: number; pattern: RegExp }[] = [
  { index: 0, pattern: /\bdomingo\b/i },
  { index: 1, pattern: /\bsegunda(?:-feira)?\b/i },
  { index: 2, pattern: /\bter[cç]a(?:-feira)?\b/i },
  { index: 3, pattern: /\bquarta(?:-feira)?\b/i },
  { index: 4, pattern: /\bquinta(?:-feira)?\b/i },
  { index: 5, pattern: /\bsexta(?:-feira)?\b/i },
  { index: 6, pattern: /\bs[aá]bado\b/i },
];

export interface DateContext {
  /** YYYY-MM-DD */
  isoDate: string;
  /** dd/mm/aaaa */
  displayDate: string;
  /** ex.: quinta-feira */
  weekday: string;
  /** 0=dom … 6=sáb */
  weekdayIndex: number;
  timestampMs: number;
}

function weekdayIndexFromDate(date: Date): number {
  const weekdayShort =
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIMEZONE,
      weekday: "short",
    })
      .formatToParts(date)
      .find((part) => part.type === "weekday")?.value ?? "Sun";

  return WEEKDAY_SHORT_TO_INDEX[weekdayShort] ?? 0;
}

export function getWeekdayIndexFromTimestamp(ms: number): number {
  return weekdayIndexFromDate(new Date(ms));
}

export function getWeekdayNameFromTimestamp(ms: number): string {
  return WEEKDAYS_PT[getWeekdayIndexFromTimestamp(ms)]!;
}

export function isoDateFromTimestamp(ms: number): string {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

export function getDateContext(now: Date = new Date()): DateContext {
  const isoDate = now.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  const displayDate = now.toLocaleDateString("pt-BR", { timeZone: TIMEZONE });
  const weekdayIndex = weekdayIndexFromDate(now);
  const weekday = WEEKDAYS_PT[weekdayIndex]!;

  return {
    isoDate,
    displayDate,
    weekday,
    weekdayIndex,
    timestampMs: now.getTime(),
  };
}

/** Extrai dia da semana citado no pedido (ex.: "pra quinta" → 4). */
export function extractRequestedWeekdayIndex(userPrompt: string): number | null {
  for (const { index, pattern } of WEEKDAY_PATTERNS) {
    if (pattern.test(userPrompt)) return index;
  }
  return null;
}

export function promptMentionsToday(userPrompt: string): boolean {
  return /\bhoje\b/i.test(userPrompt);
}

/** Próxima ocorrência do weekday a partir de `from` (inclui hoje se for o mesmo dia). */
export function resolveNextWeekdayDate(
  weekdayIndex: number,
  from: Date = new Date(),
): string {
  const start = getDateContext(from);
  let daysAhead = weekdayIndex - start.weekdayIndex;
  if (daysAhead < 0) daysAhead += 7;

  const target = new Date(from.getTime() + daysAhead * 86_400_000);
  return target.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

export function resolveTomorrowIso(from: Date = new Date()): string {
  const tomorrow = new Date(from.getTime() + 86_400_000);
  return tomorrow.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

/** Resolve weekday mencionado em um trecho (ex.: "da proxima quinta"). */
export function resolveWeekdayFromMatch(
  matchText: string,
  weekdayIndex: number,
  from: Date = new Date(),
): string {
  const forceNext =
    /\b(proxim[ao]|pr[oó]xim[ao]|que\s+vem)\b/i.test(matchText);
  const start = getDateContext(from);
  let daysAhead = weekdayIndex - start.weekdayIndex;
  if (daysAhead < 0) daysAhead += 7;
  if (forceNext && daysAhead === 0) daysAhead = 7;

  const target = new Date(from.getTime() + daysAhead * 86_400_000);
  return target.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

function weekdayIndexFromText(text: string): number | null {
  for (const { index, pattern } of WEEKDAY_PATTERNS) {
    if (pattern.test(text)) return index;
  }
  return null;
}

/** Datas de origem/destino em pedidos de reagendamento. */
export function extractRescheduleDatesFromPrompt(
  userPrompt: string,
  from: Date = new Date(),
): {
  sourceDate: string | null;
  targetDate: string | null;
  pickNextSource: boolean;
} {
  const pickNextSource = /\bproxim[oa]\s+(?:agendamento|reserva)\b/i.test(
    userPrompt,
  );

  const sourceMatch = userPrompt.match(
    /\b(?:da|de)\s+(?:a\s+)?(?:(?:proxim[ao]|pr[oó]xim[ao]|que\s+vem)\s+)?(?:(?:feira)\s*)?(domingo|segunda(?:-feira)?|ter[cç]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[aá]bado)\b/i,
  );
  const targetMatch = userPrompt.match(
    /\b(?:para|pra|pro)\s+(?:o\s+)?(?:(?:proxim[ao]|pr[oó]xim[ao]|que\s+vem)\s+)?(?:(?:feira)\s*)?(domingo|segunda(?:-feira)?|ter[cç]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[aá]bado)\b/i,
  );

  const sourceWeekday = sourceMatch?.[1]
    ? weekdayIndexFromText(sourceMatch[1])
    : null;
  const targetWeekday = targetMatch?.[1]
    ? weekdayIndexFromText(targetMatch[1])
    : null;

  let sourceDate =
    sourceMatch && sourceWeekday !== null
      ? resolveWeekdayFromMatch(sourceMatch[0], sourceWeekday, from)
      : null;

  let targetDate =
    targetMatch && targetWeekday !== null
      ? resolveWeekdayFromMatch(targetMatch[0], targetWeekday, from)
      : null;

  if (!targetDate) {
    const paraSegment = userPrompt.match(/\b(?:para|pra|pro)\s+([^,.]+)/i)?.[1];
    if (paraSegment) {
      targetDate = resolveRelativeDateFromPrompt(paraSegment.trim(), from);
    }
  }

  if (pickNextSource) {
    sourceDate = null;
  }

  return { sourceDate, targetDate, pickNextSource };
}

export function extractLocalTimeFromTimestamp(
  ms: number,
): { hours: number; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, part.value]),
  );

  return {
    hours: Number(parts.hour),
    minutes: Number(parts.minute),
  };
}

/** Resolve data relativa citada no pedido → ISO YYYY-MM-DD. */
export function resolveRelativeDateFromPrompt(
  userPrompt: string,
  from: Date = new Date(),
): string | null {
  if (/\bamanh[aã]\b/i.test(userPrompt)) {
    return resolveTomorrowIso(from);
  }
  if (promptMentionsToday(userPrompt)) {
    return getDateContext(from).isoDate;
  }

  const weekday = extractRequestedWeekdayIndex(userPrompt);
  if (weekday !== null) {
    const start = getDateContext(from);
    let daysAhead = weekday - start.weekdayIndex;
    if (daysAhead < 0) daysAhead += 7;
    if (
      daysAhead === 0 &&
      /\b(proxim[ao]|pr[oó]xim[ao]|que\s+vem)\b/i.test(userPrompt)
    ) {
      daysAhead = 7;
    }
    const target = new Date(from.getTime() + daysAhead * 86_400_000);
    return target.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  }

  const explicit = userPrompt.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (explicit?.[1]) return explicit[1];

  const brDate = userPrompt.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  if (brDate) {
    return `${brDate[3]}-${brDate[2]}-${brDate[1]}`;
  }

  return null;
}

/** Extrai horário citado no pedido (ex.: "as 17h", "17:30"). Ignora "mesmo horario". */
export function extractTimeFromPrompt(
  userPrompt: string,
): { hours: number; minutes: number } | null {
  if (/\bmesm[oa]\s+hor[áa]rio\b/i.test(userPrompt)) {
    return null;
  }

  const patterns = [
    /\b(?:as|às)\s*(\d{1,2})(?::(\d{2}))?\s*h?\b/i,
    /\b(\d{1,2}):(\d{2})\b/,
    /\b(\d{1,2})\s*h\b/i,
    /\b(\d{1,2})\s*horas?\b/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (!match?.[1]) continue;

    const hours = Number.parseInt(match[1], 10);
    const minutes = match[2] ? Number.parseInt(match[2], 10) : 0;
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours, minutes };
    }
  }

  return null;
}

/** Converte data ISO + hora local (fuso America/Sao_Paulo) em timestamp ms. */
export function timestampMsFromIsoDateAndTime(
  isoDate: string,
  hours: number,
  minutes: number,
  timeZone = TIMEZONE,
): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  let ms = Date.UTC(year, month - 1, day, hours + 3, minutes, 0);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(ms)).map((part) => [part.type, part.value]),
    );
    const gotYear = Number(parts.year);
    const gotMonth = Number(parts.month);
    const gotDay = Number(parts.day);
    const gotHour = Number(parts.hour);
    const gotMinute = Number(parts.minute);

    if (
      gotYear === year &&
      gotMonth === month &&
      gotDay === day &&
      gotHour === hours &&
      gotMinute === minutes
    ) {
      return ms;
    }

    const diffMinutes =
      (hours - gotHour) * 60 + (minutes - gotMinute) + (day - gotDay) * 24 * 60;
    ms += diffMinutes * 60_000;
  }

  return ms;
}

/** Calcula start (ms) para reservations.create a partir do pedido. */
export function resolveReservationStartFromPrompt(
  userPrompt: string,
  from: Date = new Date(),
): number | null {
  const isoDate = resolveRelativeDateFromPrompt(userPrompt, from);
  const time = extractTimeFromPrompt(userPrompt);
  if (!isoDate || !time) return null;

  return timestampMsFromIsoDateAndTime(isoDate, time.hours, time.minutes);
}

/** Rótulo legível para uma data ISO (ex.: "sábado, 13/06/2026 (2026-06-13)"). */
export function describeIsoDate(isoDate: string): string {
  const ms = timestampMsFromIsoDateAndTime(isoDate, 12, 0);
  const weekday = getWeekdayNameFromTimestamp(ms);
  const displayDate = new Date(ms).toLocaleDateString("pt-BR", {
    timeZone: TIMEZONE,
  });

  return `${weekday}, ${displayDate} (${isoDate})`;
}

/** Bloco de contexto temporal para prompts do LLM (planner, resposta, etc.). */
export function formatDateContextForPrompt(now: Date = new Date()): string {
  const ctx = getDateContext(now);

  return `Data de referência (hoje): ${ctx.displayDate} (${ctx.weekday}), ISO: ${ctx.isoDate}, fuso: ${TIMEZONE}.
Hoje é ${ctx.weekday} — não confunda com outros dias da semana.
Use esta data para interpretar expressões relativas ("hoje", "amanhã", "quinta-feira").
Ao responder sobre reservas, compare o dia-da-semana de cada início de reserva com o dia pedido — não assuma que "hoje" é o dia citado.`;
}
