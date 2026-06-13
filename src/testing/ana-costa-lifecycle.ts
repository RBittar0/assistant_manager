import { DionisioServices } from "../api/services/index.js";
import type { DionisioClient } from "../api/dionisio-client.js";
import {
  extractLocalTimeFromTimestamp,
  isoDateFromTimestamp,
  resolveRelativeDateFromPrompt,
  timestampMsFromIsoDateAndTime,
} from "../utils/date-context.js";

export const ANA_COSTA_LIFECYCLE = {
  clientName: "Ana Costa",
  phone: "11987654321",
  areaId: "area_salao" as const,
  hours: 19,
  minutes: 0,
  adults: 4,
};

export const ANA_COSTA_BOOKING_PROMPT =
  "Cadastra Ana Costa com telefone 11987654321, verifica se tem mesa no salão na próxima sexta às 19h pra 4 pessoas e, se tiver, cria a reserva.";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

export function expectedFridayDate(from: Date = new Date()): string {
  return (
    resolveRelativeDateFromPrompt("na proxima sexta", from) ??
    resolveRelativeDateFromPrompt("proxima sexta", from) ??
    ""
  );
}

export function expectedAnaReservationStartMs(isoDate: string): number {
  return timestampMsFromIsoDateAndTime(
    isoDate,
    ANA_COSTA_LIFECYCLE.hours,
    ANA_COSTA_LIFECYCLE.minutes,
  );
}

export interface AnaClientRecord {
  id: string;
  name: string;
  phone: string;
}

export interface AnaReservationRecord {
  id: string;
  clientId: string;
  areaId?: string;
  status?: string;
  date: string;
  hours: number;
  minutes: number;
  adults: number;
}

function parseReservation(item: unknown): AnaReservationRecord | null {
  const record = asRecord(item);
  const duration = asRecord(record?.duration);
  const partySize = asRecord(record?.partySize);
  const start = typeof duration?.start === "number" ? duration.start : null;
  if (!record || start === null) return null;

  const { hours, minutes } = extractLocalTimeFromTimestamp(start);
  return {
    id: String(record.id ?? ""),
    clientId: String(record.clientId ?? ""),
    areaId: typeof record.areaId === "string" ? record.areaId : undefined,
    status: typeof record.status === "string" ? record.status : undefined,
    date: isoDateFromTimestamp(start),
    hours,
    minutes,
    adults: typeof partySize?.adults === "number" ? partySize.adults : 0,
  };
}

export function createServices(client: DionisioClient): DionisioServices {
  return new DionisioServices(client);
}

export async function findAnaClient(
  services: DionisioServices,
): Promise<AnaClientRecord | null> {
  const raw = await services.clients.search({ name: ANA_COSTA_LIFECYCLE.clientName });
  const items = asArray(asRecord(raw)?.items);
  const match = items
    .map((item) => asRecord(item))
    .find(
      (item) =>
        item &&
        item.name === ANA_COSTA_LIFECYCLE.clientName &&
        item.phone === ANA_COSTA_LIFECYCLE.phone,
    );

  if (!match || typeof match.id !== "string") return null;
  return {
    id: match.id,
    name: String(match.name),
    phone: String(match.phone),
  };
}

export async function listAnaReservations(
  services: DionisioServices,
  clientId: string,
): Promise<AnaReservationRecord[]> {
  const raw = await services.reservations.list({ clientId });
  return asArray(asRecord(raw)?.items)
    .map(parseReservation)
    .filter((item): item is AnaReservationRecord => item !== null);
}

export function reservationMatchesExpected(
  reservation: AnaReservationRecord,
  isoDate: string,
): boolean {
  return (
    reservation.date === isoDate &&
    reservation.hours === ANA_COSTA_LIFECYCLE.hours &&
    reservation.minutes === ANA_COSTA_LIFECYCLE.minutes &&
    reservation.areaId === ANA_COSTA_LIFECYCLE.areaId &&
    reservation.adults === ANA_COSTA_LIFECYCLE.adults
  );
}
