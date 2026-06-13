import type { ExecutionResult } from "../agent/executor.js";
import {
  extractRequestedWeekdayIndex,
  extractRescheduleDatesFromPrompt,
  getDateContext,
  getWeekdayIndexFromTimestamp,
  getWeekdayNameFromTimestamp,
  isoDateFromTimestamp,
  promptMentionsToday,
  resolveNextWeekdayDate,
  WEEKDAYS_PT,
} from "./date-context.js";
import { formatReservationForUser, formatTimestampMs } from "./format-reservation.js";
import {
  promptAsksRescheduleReservation,
  promptAsksStoreWideReservations,
  promptMentionsTonight,
} from "./reservation-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

function findClientName(execution: ExecutionResult[]): string | undefined {
  for (const entry of execution) {
    if (entry.toolName !== "clients.search" || !entry.result.success) continue;
    const items = asArray(asRecord(entry.result.data)?.items);
    const first = asRecord(items[0]);
    if (typeof first?.name === "string") return first.name;
  }
  return undefined;
}

function findReservations(execution: ExecutionResult[]): unknown[] {
  for (const entry of execution) {
    if (
      (entry.toolName === "clients.reservations" ||
        entry.toolName === "reservations.list") &&
      entry.result.success
    ) {
      return asArray(asRecord(entry.result.data)?.items);
    }
  }
  return [];
}

function reservationStartMs(reservation: unknown): number | undefined {
  const duration = asRecord(asRecord(reservation)?.duration);
  return typeof duration?.start === "number" ? duration.start : undefined;
}

function formatReservationLine(reservation: unknown): string {
  const record = asRecord(reservation);
  const duration = asRecord(record?.duration);
  const partySize = asRecord(record?.partySize);
  const start = duration?.start;
  const parts: string[] = [];

  if (typeof start === "number") {
    parts.push(
      `${formatTimestampMs(start)} (${getWeekdayNameFromTimestamp(start)})`,
    );
  }

  const area = typeof record?.areaId === "string"
    ? record.areaId.replace(/^area_/, "")
    : undefined;
  if (area) parts.push(`área ${area}`);

  const table = typeof record?.tableId === "string"
    ? record.tableId.replace(/^mesa_/, "")
    : undefined;
  if (table) parts.push(`mesa ${table}`);

  if (typeof partySize?.adults === "number") {
    parts.push(`${partySize.adults} adulto(s)`);
  }

  if (typeof record?.status === "string") {
    parts.push(`status ${record.status}`);
  }

  return parts.join(", ");
}

function findAvailability(
  execution: ExecutionResult[],
): Record<string, unknown> | null {
  for (const entry of execution) {
    if (
      entry.toolName === "reservations.availability" &&
      entry.result.success
    ) {
      return asRecord(entry.result.data);
    }
  }
  return null;
}

interface AvailabilitySlotSummary {
  time: string;
  free: number;
  booked: number;
  capacity: number;
}

function summarizeAvailabilitySlots(
  slots: unknown[],
  eveningOnly: boolean,
): AvailabilitySlotSummary[] {
  return slots
    .map((slot) => asRecord(slot))
    .filter((slot): slot is Record<string, unknown> => slot !== null)
    .map((slot) => {
      const time = typeof slot.time === "string" ? slot.time : "";
      const hour = Number.parseInt(time.split(":")[0] ?? "0", 10);
      return {
        time,
        hour,
        free: typeof slot.free === "number" ? slot.free : 0,
        booked: typeof slot.booked === "number" ? slot.booked : 0,
        capacity: typeof slot.capacity === "number" ? slot.capacity : 0,
      };
    })
    .filter((slot) => !eveningOnly || slot.hour >= 18)
    .map(({ time, free, booked, capacity }) => ({
      time,
      free,
      booked,
      capacity,
    }));
}

function formatAvailabilitySummary(
  slots: AvailabilitySlotSummary[],
  eveningOnly: boolean,
): string {
  if (slots.length === 0) return "";

  const minFree = Math.min(...slots.map((slot) => slot.free));
  const capacity = slots[0]?.capacity ?? 0;

  if (eveningOnly) {
    return ` Ainda há ${minFree} lugares livres no turno da noite (capacidade de ${capacity} por horário).`;
  }

  return ` Ainda há ${minFree} lugares livres (capacidade de ${capacity} por horário).`;
}

function countReservedSeats(reservations: unknown[]): number {
  let seats = 0;

  for (const reservation of reservations) {
    const partySize = asRecord(asRecord(reservation)?.partySize);
    if (typeof partySize?.adults === "number") {
      seats += partySize.adults;
      continue;
    }
    seats += 1;
  }

  return seats;
}

/** Visão geral da casa: quantas reservas e lugares disponíveis. */
export function tryBuildStoreReservationsOverviewResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksStoreWideReservations(userPrompt)) {
    return null;
  }

  const listStep = execution.find(
    (entry) =>
      entry.toolName === "reservations.list" && entry.result.success,
  );
  const availability = findAvailability(execution);
  if (!listStep && !availability) return null;

  const today = getDateContext();
  const mentionsTonight = promptMentionsTonight(userPrompt);
  const mentionsToday = promptMentionsToday(userPrompt);
  const periodLabel = mentionsTonight
    ? `hoje à noite (${today.weekday}, ${today.displayDate})`
    : mentionsToday
      ? `hoje (${today.weekday}, ${today.displayDate})`
      : "o período consultado";

  const reservations = listStep ? findReservations(execution) : [];
  const listData = listStep ? asRecord(listStep.result.data) : null;
  const reservationCount =
    typeof listData?.total === "number"
      ? listData.total
      : reservations.length;
  const seatsBooked = countReservedSeats(reservations);

  const availabilitySlots = availability
    ? summarizeAvailabilitySlots(
        asArray(availability.slots),
        mentionsTonight,
      )
    : [];
  const availabilityText = formatAvailabilitySummary(
    availabilitySlots,
    mentionsTonight,
  );

  if (reservationCount === 0) {
    return `Para ${periodLabel} não temos reservas.${availabilityText}`.trim();
  }

  const reservationLabel =
    reservationCount === 1 ? "1 reserva" : `${reservationCount} reservas`;
  const seatsLabel =
    seatsBooked > 0
      ? seatsBooked === 1
        ? ", com 1 lugar ocupado"
        : `, com ${seatsBooked} lugares ocupados`
      : "";

  return `Para ${periodLabel} temos ${reservationLabel}${seatsLabel}.${availabilityText}`.trim();
}

/**
 * Resposta determinística quando o pedido cita dia da semana ou "hoje"
 * e temos reservas na execução — evita o LLM confundir quinta com sexta.
 */
export function tryBuildReservationDateResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length) return null;
  if (promptAsksStoreWideReservations(userPrompt)) return null;
  if (promptAsksRescheduleReservation(userPrompt)) return null;
  if (!/\b(agendamento|agendamentos|reserva|reservas)\b/i.test(userPrompt)) {
    return null;
  }

  const requestedWeekday = extractRequestedWeekdayIndex(userPrompt);
  const mentionsToday = promptMentionsToday(userPrompt);
  if (requestedWeekday === null && !mentionsToday) return null;

  const reservations = findReservations(execution);
  const clientName = findClientName(execution);
  const searchedClient = execution.some(
    (entry) => entry.toolName === "clients.search" && entry.result.success,
  );
  if (!clientName && !searchedClient) return null;

  const displayName = clientName ?? "O cliente";
  const today = getDateContext();

  const matching = reservations.filter((item) => {
    const start = reservationStartMs(item);
    if (start === undefined) return false;

    if (mentionsToday && !requestedWeekday) {
      return isoDateFromTimestamp(start) === today.isoDate;
    }

    if (requestedWeekday !== null) {
      return getWeekdayIndexFromTimestamp(start) === requestedWeekday;
    }

    return false;
  });

  if (requestedWeekday !== null) {
    const weekdayName = WEEKDAYS_PT[requestedWeekday]!;
    const nextDate = resolveNextWeekdayDate(requestedWeekday);
    const nextDisplay = new Date(`${nextDate}T12:00:00`).toLocaleDateString(
      "pt-BR",
      { timeZone: "America/Sao_Paulo" },
    );

    if (matching.length === 0) {
      if (reservations.length === 0) {
        return `${displayName} não possui reservas. Hoje é ${today.weekday} (${today.displayDate}).`;
      }

      const others = reservations
        .map((item) => formatReservationLine(item))
        .join("; ");

      return `${displayName} não possui reserva para ${weekdayName}. A próxima ${weekdayName} é ${nextDisplay}. Hoje é ${today.weekday} (${today.displayDate}).${
        others
          ? ` Reserva(s) em outro(s) dia(s): ${others}.`
          : ""
      }`;
    }

    if (matching.length === 1) {
      return `Sim, ${displayName} possui reserva para ${weekdayName}: ${formatReservationLine(matching[0])}.`;
    }

    const lines = matching.map((item) => `- ${formatReservationLine(item)}`);
    return `Sim, ${displayName} possui ${matching.length} reserva(s) em ${weekdayName}:\n${lines.join("\n")}`;
  }

  // só "hoje"
  if (matching.length === 0) {
    if (reservations.length === 0) {
      return `${displayName} não possui reservas para hoje (${today.displayDate}, ${today.weekday}).`;
    }
    const others = reservations
      .map((item) => formatReservationLine(item))
      .join("; ");
    return `${displayName} não possui reserva para hoje (${today.displayDate}, ${today.weekday}). Reserva(s) em outro(s) dia(s): ${others}.`;
  }

  if (matching.length === 1) {
    return `Sim, ${displayName} possui reserva para hoje: ${formatReservationLine(matching[0])}.`;
  }

  const lines = matching.map((item) => `- ${formatReservationLine(item)}`);
  return `${displayName} possui ${matching.length} reserva(s) para hoje:\n${lines.join("\n")}`;
}

/** Resposta determinística após reservations.create — usa dados reais da API. */
export function tryBuildReservationCreateResponse(
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length) return null;

  const createStep = execution.find(
    (entry) => entry.toolName === "reservations.create" && entry.result.success,
  );
  if (!createStep) return null;

  const clientName = findClientName(execution);
  const details = formatReservationForUser(createStep.result.data);

  if (clientName) {
    return `A reserva para ${clientName} foi criada com sucesso: ${details}.`;
  }

  return `Reserva criada com sucesso: ${details}.`;
}

/** Resposta determinística após reagendamento bem-sucedido — usa dados reais da API. */
export function tryBuildRescheduleSuccessResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksRescheduleReservation(userPrompt)) {
    return null;
  }

  const rescheduleStep = execution.find(
    (entry) =>
      entry.toolName === "reservations.reschedule" && entry.result.success,
  );
  if (!rescheduleStep) return null;

  const confirmStep = execution.find(
    (entry) =>
      entry.toolName === "reservations.confirm" && entry.result.success,
  );

  const clientName = findClientName(execution);
  const reservation = confirmStep?.result.data ?? rescheduleStep.result.data;
  const details = formatReservationForUser(reservation);

  let message = clientName
    ? `A reserva de ${clientName} foi reagendada: ${details}.`
    : `Reserva reagendada: ${details}.`;

  if (confirmStep) {
    message += " A reserva está confirmada.";
  }

  return message;
}

/** Resposta quando reagendamento não encontra reserva na data de origem. */
export function tryBuildRescheduleFailureResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksRescheduleReservation(userPrompt)) {
    return null;
  }

  const listStep = execution.find(
    (entry) =>
      (entry.toolName === "reservations.list" ||
        entry.toolName === "clients.reservations") &&
      entry.result.success,
  );
  if (!listStep) return null;

  const items = asArray(asRecord(listStep.result.data)?.items);
  if (items.length > 0) return null;

  const clientName = findClientName(execution) ?? "O cliente";
  const { sourceDate, pickNextSource } =
    extractRescheduleDatesFromPrompt(userPrompt);
  const dateLabel = pickNextSource
    ? "próximo agendamento"
    : sourceDate
      ? new Date(`${sourceDate}T12:00:00`).toLocaleDateString("pt-BR", {
          timeZone: "America/Sao_Paulo",
        })
      : "a data informada";

  return `${clientName} não possui reserva em ${dateLabel}. Não foi possível reagendar.`;
}
