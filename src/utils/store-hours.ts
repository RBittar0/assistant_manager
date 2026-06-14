import { getDateContext, WEEKDAYS_PT } from "./date-context.js";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

/** Converte minutos desde meia-noite para HH:MM. */
export function formatStoreMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function formatStoreHoursSlots(slots: unknown[]): string {
  if (slots.length === 0) return "fechado";

  return slots
    .map((slot) => {
      const record = asRecord(slot);
      const start = typeof record?.start === "number" ? record.start : null;
      const end = typeof record?.end === "number" ? record.end : null;
      if (start === null || end === null) return null;
      return `${formatStoreMinutes(start)} às ${formatStoreMinutes(end)}`;
    })
    .filter((label): label is string => label !== null)
    .join(", ");
}

export function dayKeyFromWeekdayIndex(weekdayIndex: number): (typeof DAY_KEYS)[number] {
  return DAY_KEYS[weekdayIndex] ?? "sun";
}

export function describeTodayStoreHours(workingHours: unknown): string | null {
  const hours = asRecord(workingHours);
  if (!hours) return null;

  const { weekday, weekdayIndex } = getDateContext();
  const dayKey = dayKeyFromWeekdayIndex(weekdayIndex);
  const slots = asArray(hours[dayKey]);
  const label = formatStoreHoursSlots(slots);

  return `Hoje (${weekday}): ${label}`;
}

export function formatWorkingHoursForPrompt(workingHours: unknown): string {
  const hours = asRecord(workingHours);
  if (!hours) return "(horários indisponíveis)";

  const { weekday, weekdayIndex } = getDateContext();
  const lines: string[] = [];

  for (let index = 0; index < DAY_KEYS.length; index++) {
    const key = DAY_KEYS[index]!;
    const slots = asArray(hours[key]);
    const dayName = WEEKDAYS_PT[index] ?? key;
    lines.push(`- ${dayName} (${key}): ${formatStoreHoursSlots(slots)}`);
  }

  const todayKey = dayKeyFromWeekdayIndex(weekdayIndex);
  const todaySlots = asArray(hours[todayKey]);
  lines.push(
    `→ Hoje é ${weekday}: ${formatStoreHoursSlots(todaySlots)} (start/end em minutos desde meia-noite; ex.: 1080=18:00, 1410=23:30)`,
  );

  return lines.join("\n");
}
