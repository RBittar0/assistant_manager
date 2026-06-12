import {
  getWeekdayNameFromTimestamp,
  isoDateFromTimestamp,
} from "./date-context.js";

const AREA_LABELS: Record<string, string> = {
  area_mezanino: "Mezanino",
  area_salao: "Salão",
  area_varanda: "Varanda",
};

/** Formata timestamp em ms para exibição ao operador (pt-BR). */
export function formatTimestampMs(ms: number): string {
  return new Date(ms).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatArea(areaId: unknown): string | undefined {
  if (typeof areaId !== "string") return undefined;
  return AREA_LABELS[areaId] ?? areaId.replace(/^area_/, "");
}

function formatTable(tableId: unknown): string | undefined {
  if (typeof tableId !== "string") return undefined;
  return tableId.replace(/^mesa_/, "");
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "pendente",
  confirmed: "confirmada",
  completed: "concluída",
  cancelled: "cancelada",
};

/** Formato legível para o operador (sem ids técnicos). */
export function formatReservationForUser(reservation: unknown): string {
  const record = asRecord(reservation);
  if (!record) return "Reserva inválida";

  const duration = asRecord(record.duration);
  const partySize = asRecord(record.partySize);
  const parts: string[] = [];

  const area = formatArea(record.areaId);
  if (area) parts.push(`Área: ${area}`);

  const table = formatTable(record.tableId);
  if (table) parts.push(`Mesa: ${table}`);

  if (typeof duration?.start === "number") {
    parts.push(`Início: ${formatTimestampMs(duration.start)}`);
  }
  if (typeof duration?.end === "number") {
    parts.push(`Término: ${formatTimestampMs(duration.end)}`);
  }

  if (typeof partySize?.adults === "number") {
    const children =
      typeof partySize.children === "number" ? partySize.children : 0;
    parts.push(
      children > 0
        ? `${partySize.adults} adulto(s) + ${children} criança(s)`
        : `${partySize.adults} adulto(s)`,
    );
  }

  if (typeof record.status === "string") {
    const status = STATUS_LABELS[record.status] ?? record.status;
    parts.push(`Status: ${status}`);
  }

  return parts.join(", ");
}

export function formatReservationSummary(reservation: unknown): string {
  const record = asRecord(reservation);
  if (!record) return "Reserva inválida";

  const duration = asRecord(record.duration);
  const partySize = asRecord(record.partySize);
  const parts: string[] = [];

  if (typeof record.id === "string") parts.push(`id=${record.id}`);
  if (typeof record.status === "string") parts.push(`status=${record.status}`);

  const area = formatArea(record.areaId);
  if (area) parts.push(`área=${area}`);

  const table = formatTable(record.tableId);
  if (table) parts.push(`mesa=${table}`);

  if (typeof duration?.start === "number") {
    const weekday = getWeekdayNameFromTimestamp(duration.start);
    parts.push(
      `início=${formatTimestampMs(duration.start)} (${weekday})`,
    );
    parts.push(`dataISO=${isoDateFromTimestamp(duration.start)}`);
  }
  if (typeof duration?.end === "number") {
    parts.push(`término=${formatTimestampMs(duration.end)}`);
  }

  if (typeof partySize?.adults === "number") {
    const children =
      typeof partySize.children === "number" ? partySize.children : 0;
    parts.push(
      children > 0
        ? `${partySize.adults} adulto(s) + ${children} criança(s)`
        : `${partySize.adults} adulto(s)`,
    );
  }

  return parts.join(", ");
}

export function formatReservationsData(data: unknown): string {
  const record = asRecord(data);
  if (!record) return JSON.stringify(data);

  const items = Array.isArray(record.items) ? record.items : [];
  const total = typeof record.total === "number" ? record.total : items.length;

  if (items.length === 0) {
    return `total=${total}, nenhuma reserva encontrada`;
  }

  const lines = items.map(
    (item, index) => `  ${index + 1}. ${formatReservationSummary(item)}`,
  );

  return [`total=${total}`, ...lines].join("\n");
}
