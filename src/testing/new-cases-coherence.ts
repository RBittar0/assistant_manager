import type { HandlePromptResult } from "../agent/orchestrator.js";
import type { DionisioClient } from "../api/dionisio-client.js";
import { DionisioServices } from "../api/services/index.js";
import type { EvalCase, StructuralCheck } from "./types.js";
import {
  ANA_COSTA_LIFECYCLE,
  createServices,
  expectedFridayDate,
  findAnaClient,
  listAnaReservations,
  reservationMatchesExpected,
} from "./ana-costa-lifecycle.js";
import type { DataCoherenceResult } from "./data-coherence-evaluator.js";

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

function toolSucceeded(
  result: HandlePromptResult,
  toolName: string,
): boolean {
  return Boolean(
    result.execution?.some(
      (entry) => entry.toolName === toolName && entry.result.success,
    ),
  );
}

export async function evaluateTop5SpendersCoupons(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  let groundTruthRows: TopSpenderRow[] = [];
  try {
    const raw = await services.clients.topSpenders({
      period: "month",
      limit: 5,
    });
    groundTruthRows = parseTopSpenderRows(raw).slice(0, 5);
    checks.push({ name: "dbQuerySucceeded", passed: true });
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

  const agentStep = result.execution?.find(
    (entry) =>
      entry.toolName === "clients.topSpenders" && entry.result.success,
  );
  checks.push({
    name: "agentExecutedTopSpenders",
    passed: Boolean(agentStep),
    detail: agentStep ? undefined : "Agente não executou clients.topSpenders",
  });

  const response = normalizeText(result.userResponse);
  const namesFound = groundTruthRows.filter((row) =>
    response.includes(normalizeText(row.name)),
  );
  checks.push({
    name: "responseListsTop5Names",
    passed: namesFound.length === groundTruthRows.length,
    detail:
      namesFound.length === groundTruthRows.length
        ? undefined
        : `Resposta cita ${namesFound.length}/${groundTruthRows.length} clientes do top 5`,
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "top5-spenders-coupons",
      clients: groundTruthRows,
    },
  };
}

export async function evaluateUpdateEmailByPhone(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);
  const expectedEmail = "maria.silva@email.com";
  const expectedPhone = "5511983384128";

  checks.push({
    name: "agentExecutedSearch",
    passed: toolSucceeded(result, "clients.search"),
    detail: toolSucceeded(result, "clients.search")
      ? undefined
      : "Agente não executou clients.search",
  });
  checks.push({
    name: "agentExecutedUpdate",
    passed: toolSucceeded(result, "clients.update"),
    detail: toolSucceeded(result, "clients.update")
      ? undefined
      : "Agente não executou clients.update",
  });

  const search = await services.clients.search({ phone: expectedPhone });
  const found = asArray(asRecord(search)?.items)[0];
  const foundRecord = asRecord(found);
  const emailOk = foundRecord?.email === expectedEmail;
  checks.push({
    name: "dbEmailUpdated",
    passed: emailOk,
    detail: emailOk
      ? undefined
      : `Email esperado ${expectedEmail}, obteve ${String(foundRecord?.email ?? "(ausente)")}`,
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "update-email-by-phone",
      phone: expectedPhone,
      email: expectedEmail,
      client: foundRecord,
    },
  };
}

export async function evaluateAnaCostaBooking(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = createServices(client);
  const friday = expectedFridayDate();

  let ana = await findAnaClient(services);
  checks.push({
    name: "dbClientExists",
    passed: Boolean(ana),
    detail: ana ? undefined : `Cliente ${ANA_COSTA_LIFECYCLE.clientName} não encontrado`,
  });

  if (ana) {
    checks.push({
      name: "dbClientPhoneMatches",
      passed: ana.phone === ANA_COSTA_LIFECYCLE.phone,
      detail:
        ana.phone === ANA_COSTA_LIFECYCLE.phone
          ? undefined
          : `Telefone esperado ${ANA_COSTA_LIFECYCLE.phone}, obteve ${ana.phone}`,
    });
  }

  const reservations = ana ? await listAnaReservations(services, ana.id) : [];
  const fridayReservation = reservations.find((item) =>
    reservationMatchesExpected(item, friday),
  );

  checks.push({
    name: "dbFridayReservationExists",
    passed: Boolean(fridayReservation),
    detail: fridayReservation
      ? undefined
      : `Nenhuma reserva na sexta (${friday}) às ${ANA_COSTA_LIFECYCLE.hours}h no salão para ${ANA_COSTA_LIFECYCLE.adults} pessoas`,
  });

  for (const tool of [
    "clients.create",
    "reservations.availability",
    "reservations.create",
  ]) {
    checks.push({
      name: `agentExecuted:${tool}`,
      passed: toolSucceeded(result, tool),
      detail: toolSucceeded(result, tool)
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
      kind: "ana-costa-booking",
      friday,
      client: ana,
      reservations,
    },
  };
}

export async function evaluateDeliveryOrdersYesterday(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  const stats = asRecord(await services.orders.stats({}));
  const byType = asRecord(stats?.byType);
  const deliveryCount =
    typeof byType?.DELIVERY === "number" ? byType.DELIVERY : null;
  const totalOrders =
    typeof stats?.totalOrders === "number" ? stats.totalOrders : null;

  checks.push({
    name: "dbDeliveryCountAvailable",
    passed: deliveryCount !== null,
    detail:
      deliveryCount !== null
        ? undefined
        : "orders.stats não retornou byType.DELIVERY",
  });

  const response = normalizeText(result.userResponse);
  const citesDeliveryCount =
    deliveryCount !== null && response.includes(String(deliveryCount));
  checks.push({
    name: "responseCitesDeliveryCount",
    passed: citesDeliveryCount,
    detail: citesDeliveryCount
      ? undefined
      : `Resposta deveria citar ${deliveryCount} pedidos de delivery (byType.DELIVERY)`,
  });

  if (totalOrders !== null && deliveryCount !== null && totalOrders !== deliveryCount) {
    const wronglyUsesTotal =
      response.includes(String(totalOrders)) &&
      !response.includes(String(deliveryCount));
    checks.push({
      name: "responseDoesNotConfuseTotalWithDelivery",
      passed: !wronglyUsesTotal,
      detail: wronglyUsesTotal
        ? `Resposta cita ${totalOrders} (total geral) em vez de ${deliveryCount} (delivery)`
        : undefined,
    });
  }

  checks.push({
    name: "agentExecutedOrdersStats",
    passed:
      toolSucceeded(result, "orders.stats") ||
      toolSucceeded(result, "analytics.orders"),
    detail:
      toolSucceeded(result, "orders.stats") ||
      toolSucceeded(result, "analytics.orders")
        ? undefined
        : "Agente não consultou orders.stats nem analytics.orders",
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "delivery-orders-yesterday",
      deliveryCount,
      totalOrders,
    },
  };
}

export async function evaluateVipBirthdayCoupon(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  for (const tool of [
    "coupons.create",
    "clients.listGroups",
    "coupons.assignGroup",
  ]) {
    checks.push({
      name: `agentExecuted:${tool}`,
      passed: toolSucceeded(result, tool),
      detail: toolSucceeded(result, tool)
        ? undefined
        : `Agente não executou ${tool} com sucesso`,
    });
  }

  const coupons = asArray(asRecord(await services.coupons.list({}))?.items);
  const vipCoupon = coupons.find((item) => {
    const record = asRecord(item);
    const name = typeof record?.name === "string" ? record.name : "";
    return /vip.*anivers|anivers.*vip/i.test(name);
  });
  const couponRecord = asRecord(vipCoupon);

  checks.push({
    name: "dbCouponCreated",
    passed: Boolean(couponRecord?.id),
    detail: couponRecord?.id
      ? undefined
      : "Cupom VIP Aniversário não encontrado no banco",
  });

  let createdCount = 0;
  if (typeof couponRecord?.id === "string") {
    const assignStep = result.execution?.find(
      (entry) =>
        entry.toolName === "coupons.assignGroup" && entry.result.success,
    );
    const assignData = asRecord(assignStep?.result.data);
    createdCount =
      typeof assignData?.createdCount === "number" ? assignData.createdCount : 0;

    if (!assignStep) {
      const instances = asRecord(
        await services.coupons.instances({ id: couponRecord.id }),
      );
      createdCount = asArray(instances?.items).length;
    }
  }

  const groups = asArray(asRecord(await services.clients.listGroups({}))?.items);
  const vipGroup = groups.find(
    (item) => asRecord(item)?.name === "VIP",
  );
  const memberCount =
    typeof asRecord(vipGroup)?.memberCount === "number"
      ? (asRecord(vipGroup)!.memberCount as number)
      : 4;

  checks.push({
    name: "dbCouponAssignedToVipGroup",
    passed: createdCount >= memberCount,
    detail:
      createdCount >= memberCount
        ? undefined
        : `Esperado distribuir para ${memberCount} membros VIP, obteve ${createdCount} instâncias`,
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "vip-birthday-coupon",
      couponId: couponRecord?.id,
      memberCount,
      createdCount,
    },
  };
}

export async function evaluatePauseDelivery2h(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  checks.push({
    name: "agentExecutedCreatePause",
    passed: toolSucceeded(result, "delivery.createPause"),
    detail: toolSucceeded(result, "delivery.createPause")
      ? undefined
      : "Agente não executou delivery.createPause",
  });

  const pauseState = asRecord(await services.delivery.currentPause({}));
  const active = pauseState?.active === true;
  checks.push({
    name: "dbDeliveryPauseActive",
    passed: active,
    detail: active ? undefined : "Nenhuma pausa de delivery ativa no banco",
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "pause-delivery-2h",
      pause: pauseState,
    },
  };
}

async function countPendingIfoodOrders(
  services: DionisioServices,
): Promise<number> {
  let offset = 0;
  let pending = 0;
  let total = 0;

  while (true) {
    const data = asRecord(await services.ifood.list({ limit: 50, offset }));
    total = typeof data?.total === "number" ? data.total : 0;
    const items = asArray(data?.items);
    pending += items.filter(
      (item) => asRecord(item)?.status === "PENDING",
    ).length;
    offset += items.length;
    if (offset >= total || items.length === 0) break;
  }

  return pending;
}

export async function evaluateIfoodPendingOrders(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  let pendingCount = 0;
  try {
    pendingCount = await countPendingIfoodOrders(services);
    checks.push({ name: "dbQuerySucceeded", passed: true });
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

  checks.push({
    name: "agentExecutedIfoodList",
    passed: toolSucceeded(result, "ifood.list"),
    detail: toolSucceeded(result, "ifood.list")
      ? undefined
      : "Agente não executou ifood.list",
  });

  const response = normalizeText(result.userResponse);
  const citesPendingCount = response.includes(String(pendingCount));
  checks.push({
    name: "responseCitesPendingCount",
    passed: citesPendingCount,
    detail: citesPendingCount
      ? undefined
      : `Resposta deveria citar ${pendingCount} pedidos pendentes`,
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "ifood-pending-orders",
      pendingCount,
    },
  };
}

async function fetchLatestIfoodOrder(
  services: DionisioServices,
): Promise<Record<string, unknown> | null> {
  const data = asRecord(await services.ifood.list({ limit: 1 }));
  const items = asArray(data?.items);
  const first = asRecord(items[0]);
  return first;
}

export async function evaluateIfoodLastOrderDetails(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  let latest: Record<string, unknown> | null = null;
  try {
    latest = await fetchLatestIfoodOrder(services);
    checks.push({ name: "dbQuerySucceeded", passed: true });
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

  checks.push({
    name: "agentExecutedIfoodList",
    passed: toolSucceeded(result, "ifood.list"),
    detail: toolSucceeded(result, "ifood.list")
      ? undefined
      : "Agente não executou ifood.list",
  });

  const response = normalizeText(result.userResponse);
  const displayId =
    typeof latest?.displayId === "string" ? latest.displayId.toLowerCase() : "";
  const customer = asRecord(latest?.customer);
  const customerName =
    typeof customer?.name === "string" ? customer.name.toLowerCase() : "";
  const status =
    typeof latest?.status === "string" ? latest.status.toLowerCase() : "";

  const citesOrder =
    (displayId.length > 0 && response.includes(displayId)) ||
    (customerName.length > 0 && response.includes(customerName)) ||
    (status.length > 0 && response.includes(status));

  checks.push({
    name: "responseCitesLatestOrder",
    passed: citesOrder,
    detail: citesOrder
      ? undefined
      : `Resposta deveria citar o pedido mais recente (${displayId || customerName || status})`,
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "ifood-last-order-details",
      latestOrderId: latest?.id,
      displayId: latest?.displayId,
      status: latest?.status,
    },
  };
}

function confirmStepData(
  result: HandlePromptResult,
): Record<string, unknown> | null {
  const step = result.execution?.find(
    (entry) => entry.toolName === "ifood.confirm" && entry.result.success,
  );
  return asRecord(step?.result.data);
}

export async function evaluateIfoodConfirmLastPending(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  checks.push({
    name: "agentExecutedIfoodList",
    passed: toolSucceeded(result, "ifood.list"),
    detail: toolSucceeded(result, "ifood.list")
      ? undefined
      : "Agente não executou ifood.list",
  });
  checks.push({
    name: "agentExecutedIfoodConfirm",
    passed: toolSucceeded(result, "ifood.confirm"),
    detail: toolSucceeded(result, "ifood.confirm")
      ? undefined
      : "Agente não executou ifood.confirm",
  });

  const confirmed = confirmStepData(result);
  const statusOk = confirmed?.status === "CONFIRMED";
  checks.push({
    name: "orderStatusConfirmed",
    passed: statusOk,
    detail: statusOk
      ? undefined
      : `Status esperado CONFIRMED, obteve ${String(confirmed?.status ?? "(ausente)")}`,
  });

  let dbStatusOk = false;
  const orderId = typeof confirmed?.id === "string" ? confirmed.id : null;
  if (orderId) {
    try {
      const detail = asRecord(await services.ifood.get({ id: orderId }));
      dbStatusOk = detail?.status === "CONFIRMED";
      checks.push({ name: "dbQuerySucceeded", passed: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      checks.push({
        name: "dbQuerySucceeded",
        passed: false,
        detail: `Consulta ao banco falhou: ${message}`,
      });
      failures.push(`Consulta ao banco falhou: ${message}`);
    }
  }

  checks.push({
    name: "dbOrderConfirmed",
    passed: dbStatusOk,
    detail: dbStatusOk
      ? undefined
      : "Pedido confirmado não refletido no banco",
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "ifood-confirm-last-pending",
      confirmedOrder: confirmed,
    },
  };
}

export async function evaluateIfoodConfirmSofia(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  _client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];

  checks.push({
    name: "agentExecutedIfoodList",
    passed: toolSucceeded(result, "ifood.list"),
  });
  checks.push({
    name: "agentExecutedIfoodConfirm",
    passed: toolSucceeded(result, "ifood.confirm"),
    detail: toolSucceeded(result, "ifood.confirm")
      ? undefined
      : "Agente não executou ifood.confirm",
  });

  const confirmed = confirmStepData(result);
  const customer = asRecord(confirmed?.customer);
  const customerName =
    typeof customer?.name === "string" ? customer.name : "";
  const citesSofia = customerName.toLowerCase().includes("sofia");
  checks.push({
    name: "confirmedSofiaOrder",
    passed: citesSofia,
    detail: citesSofia
      ? undefined
      : `Pedido confirmado deveria ser da Sofia, obteve ${customerName || "(ausente)"}`,
  });

  const statusOk = confirmed?.status === "CONFIRMED";
  checks.push({
    name: "orderStatusConfirmed",
    passed: statusOk,
    detail: statusOk
      ? undefined
      : `Status esperado CONFIRMED, obteve ${String(confirmed?.status ?? "(ausente)")}`,
  });

  for (const check of checks) {
    if (!check.passed && check.detail) failures.push(check.detail);
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
    failures,
    groundTruth: {
      kind: "ifood-confirm-sofia",
      confirmedOrder: confirmed,
    },
  };
}

export async function evaluateStoreIntegrationsActive(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  const features = asRecord(await services.store.features({}));
  const activeFlags = Object.entries(features ?? {})
    .filter(([key, value]) => key !== "storeId" && value === true)
    .map(([key]) => key);

  checks.push({
    name: "agentExecutedStoreFeatures",
    passed: toolSucceeded(result, "store.features"),
    detail: toolSucceeded(result, "store.features")
      ? undefined
      : "Agente não executou store.features",
  });

  const response = normalizeText(result.userResponse);
  const featureAliases: Record<string, string[]> = {
    ifood: ["ifood"],
    delivery: ["delivery", "entrega"],
    reservations: ["reserva", "reservas"],
    coupons: ["cupom", "cupons"],
    campaigns: ["campanha", "campanhas"],
    whatsapp: ["whatsapp"],
  };

  for (const flag of ["ifood", "delivery", "reservations", "coupons"]) {
    const expectedActive = activeFlags.some((key) =>
      normalizeText(key).includes(flag),
    );
    if (!expectedActive) continue;
    const aliases = featureAliases[flag] ?? [flag];
    const citesFlag = aliases.some((alias) => response.includes(alias));
    checks.push({
      name: `responseMentions:${flag}`,
      passed: citesFlag,
      detail: citesFlag
        ? undefined
        : `Resposta deveria mencionar funcionalidade ativa "${flag}"`,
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
      kind: "store-integrations-active",
      activeFlags,
      features,
    },
  };
}

export async function evaluateAnalyticsNoShowRate(
  _evalCase: EvalCase,
  result: HandlePromptResult,
  client: DionisioClient,
): Promise<DataCoherenceResult> {
  const checks: StructuralCheck[] = [];
  const failures: string[] = [];
  const services = new DionisioServices(client);

  const analytics = asRecord(await services.analytics.reservations({}));
  const noShowRate =
    typeof analytics?.noShowRate === "number" ? analytics.noShowRate : null;

  checks.push({
    name: "dbNoShowRateAvailable",
    passed: noShowRate !== null,
    detail:
      noShowRate !== null
        ? undefined
        : "analytics.reservations não retornou noShowRate",
  });

  checks.push({
    name: "agentExecutedAnalyticsReservations",
    passed: toolSucceeded(result, "analytics.reservations"),
    detail: toolSucceeded(result, "analytics.reservations")
      ? undefined
      : "Agente não executou analytics.reservations",
  });

  if (noShowRate !== null) {
    const response = normalizeText(result.userResponse);
    const citesRate = response.includes(String(noShowRate));
    checks.push({
      name: "responseCitesNoShowRate",
      passed: citesRate,
      detail: citesRate
        ? undefined
        : `Resposta deveria citar taxa de no-show ${noShowRate}%`,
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
      kind: "analytics-no-show-rate",
      noShowRate,
      analytics,
    },
  };
}
