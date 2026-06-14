import type { ExecutionResult } from "../agent/executor.js";
import { promptAsksReservationNoShowRate } from "./analytics-reference.js";

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

/** Resposta determinística para taxa de no-show em reservas. */
export function tryBuildAnalyticsNoShowResponse(
  userPrompt: string,
  execution: ExecutionResult[] | null,
): string | null {
  if (!execution?.length || !promptAsksReservationNoShowRate(userPrompt)) {
    return null;
  }

  const analyticsStep = execution.find(
    (entry) =>
      entry.toolName === "analytics.reservations" && entry.result.success,
  );
  if (!analyticsStep) return null;

  const data = asRecord(analyticsStep.result.data);
  const noShowRate =
    typeof data?.noShowRate === "number" ? data.noShowRate : null;
  const noShowCount =
    typeof data?.noShowCount === "number" ? data.noShowCount : null;
  const totalReservations =
    typeof data?.totalReservations === "number" ? data.totalReservations : null;

  if (noShowRate === null) return null;

  const parts = [`A taxa de no-show nas reservas do último mês é de ${noShowRate}%`];
  if (noShowCount !== null && totalReservations !== null) {
    parts.push(`(${noShowCount} de ${totalReservations} reservas)`);
  }
  return `${parts.join(" ")}.`;
}
