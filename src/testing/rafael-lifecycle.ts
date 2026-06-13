import { DionisioServices } from "../api/services/index.js";
import type { DionisioClient } from "../api/dionisio-client.js";
import {
  extractLocalTimeFromTimestamp,
  extractRescheduleDatesFromPrompt,
  isoDateFromTimestamp,
  resolveRelativeDateFromPrompt,
  timestampMsFromIsoDateAndTime,
} from "../utils/date-context.js";

export const RAFAEL_LIFECYCLE = {
  clientName: "Rafael Bittar",
  phone: "62999999999",
  areaId: "area_varanda" as const,
  hours: 5,
  minutes: 0,
  adults: 2,
};

export const RAFAEL_CREATE_PROMPT =
  "Cria um cliente chamado Rafael Bittar com o telefone 62999999999 e cria um agendamento pra próxima quinta na varanda às 05h para 2 pessoas.";

export const RAFAEL_RESCHEDULE_PROMPT =
  "Altera o agendamento do Rafael Bittar da próxima quinta para a próxima sexta-feira no mesmo horário, confirmando disponibilidade e depois confirmando o agendamento.";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

export function expectedThursdayDate(from: Date = new Date()): string {
  return (
    resolveRelativeDateFromPrompt("pra proxima quinta-feira", from) ??
    resolveRelativeDateFromPrompt("proxima quinta", from) ??
    ""
  );
}

export function expectedFridayDate(from: Date = new Date()): string {
  const { targetDate } = extractRescheduleDatesFromPrompt(
    RAFAEL_RESCHEDULE_PROMPT,
    from,
  );
  return targetDate ?? "";
}

export function expectedReservationStartMs(isoDate: string): number {
  return timestampMsFromIsoDateAndTime(
    isoDate,
    RAFAEL_LIFECYCLE.hours,
    RAFAEL_LIFECYCLE.minutes,
  );
}

export interface RafaelClientRecord {
  id: string;
  name: string;
  phone: string;
}

export interface RafaelReservationRecord {
  id: string;
  clientId: string;
  areaId?: string;
  status?: string;
  date: string;
  hours: number;
  minutes: number;
}

function parseReservation(item: unknown): RafaelReservationRecord | null {
  const record = asRecord(item);
  const duration = asRecord(record?.duration);
  const start = typeof duration?.start === "number" ? duration.start : null;
  if (!record || start === null) return null;

  const { hours, minutes } = extractLocalTimeFromTimestamp(start);
  return {
    id: typeof record.id === "string" ? record.id : "",
    clientId: typeof record.clientId === "string" ? record.clientId : "",
    areaId: typeof record.areaId === "string" ? record.areaId : undefined,
    status: typeof record.status === "string" ? record.status : undefined,
    date: isoDateFromTimestamp(start),
    hours,
    minutes,
  };
}

export async function findRafaelClient(
  services: DionisioServices,
): Promise<RafaelClientRecord | null> {
  const raw = (await services.clients.search({
    name: RAFAEL_LIFECYCLE.clientName,
  })) as { items?: Array<{ id: string; name: string; phone: string }> };

  const match = (raw.items ?? []).find(
    (item) =>
      item.name === RAFAEL_LIFECYCLE.clientName &&
      item.phone === RAFAEL_LIFECYCLE.phone,
  );

  return match ?? null;
}

export async function listRafaelReservations(
  services: DionisioServices,
  clientId: string,
): Promise<RafaelReservationRecord[]> {
  const raw = (await services.reservations.list({ clientId })) as {
    items?: unknown[];
  };

  return asArray(raw.items)
    .map(parseReservation)
    .filter((item): item is RafaelReservationRecord => item !== null);
}

export function reservationMatchesExpected(
  reservation: RafaelReservationRecord,
  expectedDate: string,
): boolean {
  return (
    reservation.date === expectedDate &&
    reservation.hours === RAFAEL_LIFECYCLE.hours &&
    reservation.minutes === RAFAEL_LIFECYCLE.minutes &&
    reservation.areaId === RAFAEL_LIFECYCLE.areaId
  );
}

export function createServices(client: DionisioClient): DionisioServices {
  return new DionisioServices(client);
}
