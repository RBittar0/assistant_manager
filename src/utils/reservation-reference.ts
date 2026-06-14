const AREA_ALIASES: Record<string, "area_salao" | "area_varanda" | "area_mezanino"> =
  {
    salao: "area_salao",
    salão: "area_salao",
    varanda: "area_varanda",
    mezanino: "area_mezanino",
  };

/** Consulta de mesa/lugar sem criar reserva (ex.: "tem mesa na varanda sábado?"). */
export function promptAsksAvailabilityCheck(userPrompt: string): boolean {
  if (promptAsksCreateReservation(userPrompt)) return false;
  if (promptAsksRescheduleReservation(userPrompt)) return false;
  if (promptAsksStoreWideReservations(userPrompt)) return false;

  return (
    /\b(?:tem|h[aá]|existe)\s+(?:mesa|lugares?)\b/i.test(userPrompt) ||
    /\bmesa[s]?\s+(?:dispon[ií]vel|livre|na\s+|no\s+)/i.test(userPrompt) ||
    /\bdisponibilidade\s+(?:de\s+)?mesa/i.test(userPrompt)
  );
}

export function promptAsksCreateReservation(userPrompt: string): boolean {
  if (promptAsksRescheduleReservation(userPrompt)) return false;

  return (
    /\b(crie|cria|criar|agende|agendar|nova|novo)\b/i.test(userPrompt) &&
    /\b(reserva|reservas|agendamento|agendamentos)\b/i.test(userPrompt)
  );
}

export function promptAsksRescheduleReservation(userPrompt: string): boolean {
  return (
    /\b(reagend\w*|remarc\w*|alter\w*)\b/i.test(userPrompt) &&
    /\b(reserva|reservas|agendamento|agendamentos)\b/i.test(userPrompt)
  );
}

/** Cancelar reserva de cliente (ex.: "cancela a reserva da Vanessa"). */
export function promptAsksCancelReservation(userPrompt: string): boolean {
  return (
    /\b(cancel\w*|desist\w*)\b/i.test(userPrompt) &&
    /\b(reserva|reservas|agendamento|agendamentos)\b/i.test(userPrompt)
  );
}

/** Consulta operacional da casa (ex.: "quantas reservas temos hoje"), não de um cliente. */
export function promptAsksStoreWideReservations(userPrompt: string): boolean {
  if (
    !/\b(reserva|reservas|agendamento|agendamentos|mesa|mesas|lugares?)\b/i.test(
      userPrompt,
    )
  ) {
    return false;
  }

  const storeWide =
    /\b(quantas?\s+reservas?|reservas?\s+temos|temos\s+(?:pra|para)|lugares?\s+(?:ainda\s+)?sobram|lugares?\s+dispon|quanto[s]?\s+lugares?|disponibilidade|capacidade|movimento)\b/i.test(
      userPrompt,
    );

  const clientSpecific =
    /\breservas?\s+(?:do|da|de)\s+\S+/i.test(userPrompt) ||
    /\bagendamentos?\s+(?:do|da|de)\s+\S+/i.test(userPrompt) ||
    /\b(?:do|da|de)\s+[A-ZÀ-Ú][\wà-ú]+/i.test(userPrompt) ||
    /\bcliente\s+(?:chamado|com\s+o\s+nome)\b/i.test(userPrompt);

  return storeWide && !clientSpecific;
}

/** Pedido cita lugares livres, capacidade ou disponibilidade operacional. */
export function promptAsksReservationCapacity(userPrompt: string): boolean {
  return /\b(lugares?\s+(?:ainda\s+)?sobram|lugares?\s+dispon[ií]ve|quanto[s]?\s+lugares?|capacidade|disponibilidade|movimento)\b/i.test(
    userPrompt,
  );
}

export function promptMentionsTonight(userPrompt: string): boolean {
  return /\b(à noite|a noite|noite|noturno)\b/i.test(userPrompt);
}

/** "proximo agendamento" / "proxima reserva" — origem sem data explícita. */
export function promptAsksNextReservation(userPrompt: string): boolean {
  return /\bproxim[oa]\s+(?:agendamento|reserva)\b/i.test(userPrompt);
}

/** "mesmo horario" — mantém horário da reserva original no reagendamento. */
export function promptKeepsOriginalReservationTime(userPrompt: string): boolean {
  return /\bmesm[oa]\s+hor[áa]rio\b/i.test(userPrompt);
}

export function extractPartySizeFromPrompt(userPrompt: string): number | null {
  const patterns = [
    /\b(\d+)\s+pessoas?\b/i,
    /\b(\d+)\s+(?:adultos?|convidados?)\b/i,
    /\bpara\s+(\d+)\s+pessoas?\b/i,
  ];

  for (const pattern of patterns) {
    const match = userPrompt.match(pattern);
    if (match?.[1]) {
      const size = Number.parseInt(match[1], 10);
      if (size > 0) return size;
    }
  }

  return null;
}

export function extractAreaIdFromPrompt(
  userPrompt: string,
): "area_salao" | "area_varanda" | "area_mezanino" | null {
  const normalized = userPrompt
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

  for (const [alias, areaId] of Object.entries(AREA_ALIASES)) {
    const key = alias.normalize("NFD").replace(/\p{M}/gu, "");
    if (new RegExp(`\\b${key}\\b`, "i").test(normalized)) {
      return areaId;
    }
  }

  return null;
}
