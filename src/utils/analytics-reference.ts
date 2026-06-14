/** Taxa de no-show / não comparecimento em reservas. */
export function promptAsksReservationNoShowRate(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();
  return (
    /\bno[- ]?show\b/.test(normalized) ||
    /\bn[aã]o\s+comparec\w*/.test(normalized) ||
    (/\btaxa\b/.test(normalized) &&
      /\b(reserva|reservas|agendamento)\b/.test(normalized))
  );
}
