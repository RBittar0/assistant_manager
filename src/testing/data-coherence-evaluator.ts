import type { HandlePromptResult } from "../agent/orchestrator.js";
import { DionisioServices } from "../api/services/index.js";
import type { DionisioClient } from "../api/dionisio-client.js";
import {
  extractMinSpentFromPrompt,
  extractSpendingPeriod,
} from "../utils/client-reference.js";
import type { EvalCase, StructuralCheck } from "./types.js";
import {
  evaluateAnaCostaBooking,
  evaluateDeliveryOrdersYesterday,
  evaluatePauseDelivery2h,
  evaluateTop5SpendersCoupons,
  evaluateUpdateEmailByPhone,
  evaluateVipBirthdayCoupon,
  evaluateIfoodPendingOrders,
  evaluateIfoodLastOrderDetails,
  evaluateIfoodConfirmLastPending,
  evaluateIfoodConfirmSofia,
  evaluateStoreIntegrationsActive,
  evaluateAnalyticsNoShowRate,
} from "./new-cases-coherence.js";
import {
  createServices,
  expectedFridayDate,
  expectedThursdayDate,
  findRafaelClient,
  listRafaelReservations,
  RAFAEL_LIFECYCLE,
  reservationMatchesExpected,
} from "./rafael-lifecycle.js";

export interface DataCoherenceResult {
  passed: boolean;
  checks: StructuralCheck[];
  failures: string[];
  groundTruth?: Record<string, unknown>;
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

interface TopSpenderRow {
  id: string;
  name: string;
  spent: number;
  couponsUsed: number;
}

function parseTopSpenderRows(data: unknown): TopSpenderRow[] {
  const items = asArray(asRecord(data)?.items);
  const rows: TopSpenderRow[] = [];

  for (const item of items) {
    const record = asRecord(item);
    const client = asRecord(record?.client);
    const id = typeof client?.id === "string" ? client.id : null;
    const name = typeof client?.name === "string" ? client.name : null;
    const spent = typeof record?.spent === "number" ? record.spent : null;
    const couponsUsed =
      typeof record?.couponsUsed === "number" ? record.couponsUsed : null;

    if (!id || !name || spent === null || couponsUsed === null) continue;
    rows.push({ id, name, spent, couponsUsed });
  }

  return rows;
}

function filterNeverUsedCoupon(rows: TopSpenderRow[]): TopSpenderRow[] {
  return rows.filter((row) => row.couponsUsed === 0);
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) {
    if (!b.has(value)) return false;
  }
  return true;
}

function findTopSpendersExecution(result: HandlePromptResult) {
  return result.execution?.find(
    (entry) =>
      entry.toolName === "clients.topSpenders" && entry.result.success,
  );
}

async function evaluateTopSpendersNoCoupon(
  evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];

  const minSpent = extractMinSpentFromPrompt(evalCase.prompt) ?? 500;
  const period = extractSpendingPeriod(evalCase.prompt) ?? "month";
  const services = new DionisioServices(client);

  let groundTruthRows: TopSpenderRow[] = [];
  try {
    const raw = await services.clients.topSpenders({
      period,
      minSpent,
      limit: 100,
    });
    groundTruthRows = filterNeverUsedCoupon(parseTopSpenderRows(raw));
    checks.push({
      name: "dbQuerySucceeded",
      passed: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    checks.push({
      name: "dbQuerySucceeded",
      passed: false,
      detail: `Consulta ao banco falhou: ${message}`,
    });
    failures.push(`Consulta ao banco falhou: ${message}`);
    return { passed: false, checks, failures };
  }

  const expectedIds = new Set(groundTruthRows.map((row) => row.id));
  const groundTruth = {
    kind: "top-spenders-no-coupon",
    expectedCount: groundTruthRows.length,
    clients: groundTruthRows.map(({ id, name, spent }) => ({ id, name, spent })),
  };

  const agentStep = findTopSpendersExecution(result);
  checks.push({
    name: "agentExecutedTopSpenders",
    passed: Boolean(agentStep),
    detail: agentStep ? undefined : "Agente não executou clients.topSpenders com sucesso",
  });

  if (agentStep) {
    const agentRows = filterNeverUsedCoupon(
      parseTopSpenderRows(agentStep.result.data),
    );
    const agentIds = new Set(agentRows.map((row) => row.id));
    const idsMatch = setsEqual(agentIds, expectedIds);
    checks.push({
      name: "agentDataMatchesDb",
      passed: idsMatch,
      detail: idsMatch
        ? undefined
        : `IDs do agente (${[...agentIds].join(", ")}) ≠ banco (${[...expectedIds].join(", ")})`,
    });

    const agentSpentMatch = agentRows.every((row) => {
      const expected = groundTruthRows.find((item) => item.id === row.id);
      return expected?.spent === row.spent;
    });
    checks.push({
      name: "agentSpentValuesMatchDb",
      passed: agentSpentMatch,
      detail: agentSpentMatch
        ? undefined
        : "Valores de gasto retornados pelo agente divergem do banco",
    });
  }

  const response = normalizeText(result.userResponse);
  const namesFound = groundTruthRows.filter((row) =>
    response.includes(normalizeText(row.name)),
  );
  const allNamesInResponse =
    groundTruthRows.length === 0
      ? /\b(nenhum|0)\b/.test(response)
      : namesFound.length === groundTruthRows.length;

  checks.push({
    name: "responseListsAllDbClients",
    passed: allNamesInResponse,
    detail: allNamesInResponse
      ? undefined
      : groundTruthRows.length === 0
        ? "Resposta deveria indicar que não há clientes"
        : `Resposta cita ${namesFound.length}/${groundTruthRows.length} clientes do banco (faltam: ${groundTruthRows
            .filter((row) => !namesFound.includes(row))
            .map((row) => row.name)
            .join(", ")})`,
  });

  const falsePositiveNames =
    groundTruthRows.length > 0
      ? extractSpendingMentions(result.userResponse).filter(
          (name) =>
            !groundTruthRows.some(
              (row) => normalizeText(row.name) === normalizeText(name),
            ),
        )
      : [];

  if (groundTruthRows.length > 0) {
    checks.push({
      name: "responseHasNoExtraClients",
      passed: falsePositiveNames.length === 0,
      detail:
        falsePositiveNames.length === 0
          ? undefined
          : `Resposta cita clientes fora do banco: ${falsePositiveNames.join(", ")}`,
    });
  }

  for (const check of checks) {
    if (!check.passed && check.detail) {
      failures.push(check.detail);
    }
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth,
  };
}

/** Nomes citados como "Nome Sobrenome (R$123)" na resposta. */
function extractSpendingMentions(userResponse: string): string[] {
  const matches = [
    ...userResponse.matchAll(
      /([A-ZÀ-Ú][a-zà-ú]+(?:\s+[A-ZÀ-Ú][a-zà-ú]+)+)\s*\(R\$\s*\d+/g,
    ),
  ];
  return [...new Set(matches.map((match) => match[1]))];
}

async function evaluateRafaelCreateClientReservation(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = createServices(client);
  const thursday = expectedThursdayDate();

  let rafael = await findRafaelClient(services);
  checks.push({
    name: "dbClientExists",
    passed: Boolean(rafael),
    detail: rafael ? undefined : `Cliente ${RAFAEL_LIFECYCLE.clientName} não encontrado no banco`,
  });

  if (rafael) {
    const phoneOk = rafael.phone === RAFAEL_LIFECYCLE.phone;
    checks.push({
      name: "dbClientPhoneMatches",
      passed: phoneOk,
      detail: phoneOk
        ? undefined
        : `Telefone esperado ${RAFAEL_LIFECYCLE.phone}, obteve ${rafael.phone}`,
    });
  }

  const reservations = rafael
    ? await listRafaelReservations(services, rafael.id)
    : [];
  const thursdayReservation = reservations.find((item) =>
    reservationMatchesExpected(item, thursday),
  );

  checks.push({
    name: "dbThursdayReservationExists",
    passed: Boolean(thursdayReservation),
    detail: thursdayReservation
      ? undefined
      : `Nenhuma reserva de ${RAFAEL_LIFECYCLE.clientName} na quinta (${thursday}) às ${RAFAEL_LIFECYCLE.hours}h na varanda`,
  });

  if (thursdayReservation) {
    checks.push({
      name: "dbReservationAreaMatches",
      passed: thursdayReservation.areaId === RAFAEL_LIFECYCLE.areaId,
      detail:
        thursdayReservation.areaId === RAFAEL_LIFECYCLE.areaId
          ? undefined
          : `Área esperada ${RAFAEL_LIFECYCLE.areaId}, obteve ${thursdayReservation.areaId ?? "(sem área)"}`,
    });
  }

  const createdClient = result.execution?.find(
    (entry) => entry.toolName === "clients.create" && entry.result.success,
  );
  const createdReservation = result.execution?.find(
    (entry) => entry.toolName === "reservations.create" && entry.result.success,
  );

  checks.push({
    name: "agentCreatedClient",
    passed: Boolean(createdClient),
    detail: createdClient ? undefined : "Agente não executou clients.create com sucesso",
  });
  checks.push({
    name: "agentCreatedReservation",
    passed: Boolean(createdReservation),
    detail: createdReservation
      ? undefined
      : "Agente não executou reservations.create com sucesso",
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "rafael-create-client-reservation",
      thursday,
      client: rafael,
      reservations,
    },
  };
}

async function evaluateRafaelRescheduleConfirm(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = createServices(client);
  const thursday = expectedThursdayDate();
  const friday = expectedFridayDate();

  const rafael = await findRafaelClient(services);
  checks.push({
    name: "dbClientExists",
    passed: Boolean(rafael),
    detail: rafael
      ? undefined
      : `Cliente ${RAFAEL_LIFECYCLE.clientName} ausente — rode o caso rafael-create-client-reservation antes`,
  });

  const reservations = rafael
    ? await listRafaelReservations(services, rafael.id)
    : [];
  const fridayReservation = reservations.find((item) =>
    reservationMatchesExpected(item, friday),
  );
  const thursdayReservation = reservations.find((item) =>
    reservationMatchesExpected(item, thursday),
  );

  checks.push({
    name: "dbFridayReservationExists",
    passed: Boolean(fridayReservation),
    detail: fridayReservation
      ? undefined
      : `Nenhuma reserva na sexta (${friday}) às ${RAFAEL_LIFECYCLE.hours}h`,
  });
  checks.push({
    name: "dbThursdayReservationRemoved",
    passed: !thursdayReservation,
    detail: thursdayReservation
      ? `Reserva ainda existe na quinta (${thursday})`
      : undefined,
  });

  if (fridayReservation) {
    checks.push({
      name: "dbReservationConfirmed",
      passed: fridayReservation.status === "confirmed",
      detail:
        fridayReservation.status === "confirmed"
          ? undefined
          : `Status esperado confirmed, obteve ${fridayReservation.status ?? "(sem status)"}`,
    });
  }

  const executedTools = new Set(
    (result.execution ?? [])
      .filter((entry) => entry.result.success)
      .map((entry) => entry.toolName),
  );

  for (const tool of [
    "clients.search",
    "reservations.list",
    "reservations.availability",
    "reservations.reschedule",
    "reservations.confirm",
  ]) {
    checks.push({
      name: `agentExecuted:${tool}`,
      passed: executedTools.has(tool),
      detail: executedTools.has(tool)
        ? undefined
        : `Agente não executou ${tool} com sucesso`,
    });
  }

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "rafael-reschedule-confirm",
      thursday,
      friday,
      client: rafael,
      reservations,
    },
  };
}

const EVALUATORS: Record<
  string,
  (
    evalCase: EvalCase,
    result: HandlePromptResult,
    client: DionisioClient,
  ) => Promise<DataCoherenceResult>
> = {
  "top-spenders-no-coupon": evaluateTopSpendersNoCoupon,
  "rafael-create-client-reservation": evaluateRafaelCreateClientReservation,
  "rafael-reschedule-confirm": evaluateRafaelRescheduleConfirm,
  "top5-spenders-coupons": evaluateTop5SpendersCoupons,
  "update-email-by-phone": evaluateUpdateEmailByPhone,
  "ana-costa-booking": evaluateAnaCostaBooking,
  "delivery-orders-yesterday": evaluateDeliveryOrdersYesterday,
  "vip-birthday-coupon": evaluateVipBirthdayCoupon,
  "pause-delivery-2h": evaluatePauseDelivery2h,
  "ifood-pending-orders": evaluateIfoodPendingOrders,
  "ifood-last-order-details": evaluateIfoodLastOrderDetails,
  "ifood-confirm-last-pending": evaluateIfoodConfirmLastPending,
  "ifood-confirm-sofia": evaluateIfoodConfirmSofia,
  "store-integrations-active": evaluateStoreIntegrationsActive,
  "analytics-no-show-rate": evaluateAnalyticsNoShowRate,
};

export async function evaluateDataCoherence(
  evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  if (!evalCase.dataCoherence) {
    return { passed: true, checks: [], failures: [] };
  }

  const evaluator = EVALUATORS[evalCase.dataCoherence];
  if (!evaluator) {
    return {
      passed: false,
      checks: [
        {
          name: "dataCoherenceEvaluator",
          passed: false,
          detail: `Avaliador desconhecido: ${evalCase.dataCoherence}`,
        },
      ],
      failures: [`Avaliador de coerência desconhecido: ${evalCase.dataCoherence}`],
    };
  }

  return evaluator(evalCase, result, client);
}
