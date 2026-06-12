import type { ExecutionResult } from "../agent/executor.js";
import {
  extractRequestedWeekdayIndex,
  getDateContext,
  getWeekdayIndexFromTimestamp,
  getWeekdayNameFromTimestamp,
  isoDateFromTimestamp,
  promptMentionsToday,
  resolveNextWeekdayDate,
  WEEKDAYS_PT,
} from "./date-context.js";
import { formatReservationForUser, formatTimestampMs } from "./format-reservation.js";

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

/**
 * Resposta determinística quando o pedido cita dia da semana ou "hoje"
 * e temos reservas na execução — evita o LLM confundir quinta com sexta.
 */
export function tryBuildReservationDateResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length) return null;
  if (!/\b(agendamento|agendamentos|reserva|reservas)\b/i.test(userPrompt)) {
    return null;
  }

  const requestedWeekday = extractRequestedWeekdayIndex(userPrompt);
  const mentionsToday = promptMentionsToday(userPrompt);
  if (requestedWeekday === null && !mentionsToday) return null;

  const reservations = findReservations(execution);
  const clientName = findClientName(execution) ?? "O cliente";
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
        return `${clientName} não possui reservas. Hoje é ${today.weekday} (${today.displayDate}).`;
      }

      const others = reservations
        .map((item) => formatReservationLine(item))
        .join("; ");

      return `${clientName} não possui reserva para ${weekdayName}. A próxima ${weekdayName} é ${nextDisplay}. Hoje é ${today.weekday} (${today.displayDate}).${
        others
          ? ` Reserva(s) em outro(s) dia(s): ${others}.`
          : ""
      }`;
    }

    if (matching.length === 1) {
      return `Sim, ${clientName} possui reserva para ${weekdayName}: ${formatReservationLine(matching[0])}.`;
    }

    const lines = matching.map((item) => `- ${formatReservationLine(item)}`);
    return `Sim, ${clientName} possui ${matching.length} reserva(s) em ${weekdayName}:\n${lines.join("\n")}`;
  }

  // só "hoje"
  if (matching.length === 0) {
    if (reservations.length === 0) {
      return `${clientName} não possui reservas para hoje (${today.displayDate}, ${today.weekday}).`;
    }
    const others = reservations
      .map((item) => formatReservationLine(item))
      .join("; ");
    return `${clientName} não possui reserva para hoje (${today.displayDate}, ${today.weekday}). Reserva(s) em outro(s) dia(s): ${others}.`;
  }

  if (matching.length === 1) {
    return `Sim, ${clientName} possui reserva para hoje: ${formatReservationLine(matching[0])}.`;
  }

  const lines = matching.map((item) => `- ${formatReservationLine(item)}`);
  return `${clientName} possui ${matching.length} reserva(s) para hoje:\n${lines.join("\n")}`;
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
