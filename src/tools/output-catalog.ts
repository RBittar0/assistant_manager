import type { ToolField } from "../types/tool.js";

export interface ToolOutputSpec {
  summary: string;
  fields: ToolField[];
}

const LIST_OUTPUT: ToolOutputSpec = {
  summary: "Lista paginada com total e items[]",
  fields: [
    { name: "total", type: "number", required: false },
    { name: "items", type: "array<object>", required: false, description: "Registros encontrados" },
    { name: "limit", type: "number", required: false },
    { name: "offset", type: "number", required: false },
  ],
};

const ENTITY_OUTPUT: ToolOutputSpec = {
  summary: "Entidade única com campo id",
  fields: [
    { name: "id", type: "string", required: true, description: "Identificador do recurso" },
  ],
};

const OVERRIDES: Record<string, ToolOutputSpec> = {
  "clients.list": {
    summary: "Página de clientes",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description: "Clientes com id, name, phone, clientGroupIds[]",
      },
    ],
  },
  "clients.search": {
    summary: "Clientes encontrados por nome ou telefone",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description: "Clientes com id, name, phone",
      },
    ],
  },
  "clients.get": {
    summary: "Detalhe de um cliente",
    fields: [
      { name: "id", type: "string", required: true },
      { name: "name", type: "string", required: false },
      { name: "phone", type: "string", required: false },
      { name: "clientGroupIds", type: "array<string>", required: false },
    ],
  },
  "clients.inactive": {
    summary: "Clientes inativos há N dias",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description: "Objetos com client{id,name,phone} e lastVisitAt",
      },
    ],
  },
  "clients.listGroups": LIST_OUTPUT,
  "clients.createGroup": {
    summary: "Grupo de clientes criado",
    fields: [
      { name: "id", type: "string", required: true, description: "grp_..." },
      { name: "name", type: "string", required: false },
      { name: "rules", type: "object", required: false },
      { name: "memberCount", type: "number", required: false },
    ],
  },
  "clients.addGroupMembers": {
    summary: "Clientes adicionados ao grupo",
    fields: [
      { name: "groupId", type: "string", required: false },
      { name: "addedCount", type: "number", required: false },
      { name: "memberCount", type: "number", required: false },
    ],
  },
  "clients.topSpenders": {
    summary: "Ranking de clientes por gasto",
    fields: [
      { name: "period", type: "string", required: false, description: "month | all" },
      { name: "minSpent", type: "number", required: false },
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description:
          "Cada item: client{id,name,phone,...}, spent (R$), couponsUsed (nº de cupons usados). Para 'nunca usaram cupom', filtre couponsUsed === 0.",
      },
    ],
  },
  "reservations.list": {
    summary: "Reservas filtradas por data/status/clientId",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description: "Reservas com id, clientId, duration.start (timestamp ms), status, partySize",
      },
    ],
  },
  "reservations.availability": {
    summary: "Disponibilidade de mesas por data",
    fields: [
      { name: "date", type: "string", required: false },
      {
        name: "slots",
        type: "array<object>",
        required: false,
        description: "Horários com capacidade disponível",
      },
    ],
  },
  "reservations.reschedule": ENTITY_OUTPUT,
  "coupons.list": {
    summary: "Lista de cupons",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description: "Cupons com id, name, status, type — use name para resolver cupom citado pelo operador",
      },
    ],
  },
  "coupons.create": {
    summary: "Cupom criado",
    fields: [
      { name: "id", type: "string", required: true, description: "ID do cupom (cpn_...)" },
      { name: "name", type: "string", required: false },
      { name: "status", type: "string", required: false },
    ],
  },
  "coupons.assignGroup": {
    summary: "Instâncias geradas para clientes do grupo",
    fields: [
      { name: "couponId", type: "string", required: true },
      { name: "groupId", type: "string", required: true },
      { name: "createdCount", type: "number", required: true },
      {
        name: "instances",
        type: "array<object>",
        required: false,
        description: "Instâncias com id, code, clientId, state",
      },
    ],
  },
  "coupons.assignClient": ENTITY_OUTPUT,
  "coupons.assignInstance": ENTITY_OUTPUT,
  "coupons.instances": {
    summary: "Instâncias/códigos do cupom distribuídos",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description: "Instâncias com id, code, clientId, state",
      },
    ],
  },
  "coupons.deactivate": ENTITY_OUTPUT,
  "ifood.list": {
    summary: "Pedidos iFood paginados (mais recentes primeiro)",
    fields: [
      { name: "total", type: "number", required: false },
      {
        name: "items",
        type: "array<object>",
        required: false,
        description:
          "Pedidos com id (ifo_...), displayId, status, customer{name,phone}, items[], totalPrice, createdAt",
      },
    ],
  },
  "ifood.get": {
    summary: "Detalhe de um pedido iFood",
    fields: [
      { name: "id", type: "string", required: true, description: "ifo_..." },
      { name: "displayId", type: "string", required: false },
      { name: "status", type: "string", required: false },
      { name: "orderType", type: "string", required: false },
      {
        name: "customer",
        type: "object",
        required: false,
        description: "name, phone",
      },
      { name: "items", type: "array<object>", required: false },
      { name: "totalPrice", type: "number", required: false },
      { name: "createdAt", type: "number", required: false },
    ],
  },
};

const DESCRIPTION_OVERRIDES: Record<string, string> = {
  "clients.search":
    "Busca clientes por nome ou telefone. Use para resolver ambiguidade de nomes antes de operações em reservas.",
  "clients.inactive":
    "Clientes sem visita há N dias (parâmetro days). Use para consultar inativos; para campanhas, prefira clients.createGroup com rules.inactiveDays.",
  "clients.listGroups":
    "Lista grupos de clientes com id, name, rules e memberCount.",
  "clients.createGroup":
    "Cria grupo estático ou dinâmico. rules.inactiveDays captura inativos; combine com coupons.assignGroup para distribuir cupom ao grupo.",
  "clients.addGroupMembers":
    "Adiciona clientIds manualmente a um grupo existente (groupId).",
  "clients.list":
    "Lista clientes com filtros opcionais. Use groupId para filtrar por grupo.",
  "clients.topSpenders":
    "Ranking de clientes por gasto (period, minSpent). Cada item traz spent e couponsUsed — para 'nunca usaram cupom', basta filtrar couponsUsed === 0; não use coupons.instances.",
  "clients.reservations":
    "Reservas/agendamentos de um cliente por id (cli_...). Use após clients.search quando o operador citar o nome.",
  "reservations.list":
    "Lista reservas. Filtre por date (YYYY-MM-DD), status ou clientId obtido de clients.search.",
  "reservations.availability":
    "Consulta disponibilidade de mesas/horários numa data. Use antes de remarcar ou criar reserva.",
  "reservations.reschedule":
    "Remarca reserva para novo horário (start em timestamp ms). Operação destrutiva — exige confirmação.",
  "reservations.get":
    "Detalhe de uma reserva por id, incluindo start (timestamp ms) e clientId.",
  "ifood.list":
    "Lista pedidos iFood (filtros: date, status, limit, offset). items[] traz id (ifo_...), displayId, status, customer{name,phone}, items[], totalPrice, createdAt — ordenados do mais recente ao mais antigo.",
  "ifood.get":
    "Detalhe completo de um pedido iFood por id (ifo_...). Use após ifood.list para obter o id do pedido citado ou do mais recente (items[0].id).",
  "ifood.confirm":
    "Confirma pedido iFood PENDING → CONFIRMED. Não confundir com reservations.confirm.",
  "ifood.dispatch":
    "Despacha pedido iFood para entrega. Requer id do pedido (ifo_...).",
  "ifood.cancel":
    "Cancela pedido iFood irreversivelmente. Operação destrutiva — exige confirmação.",
  "coupons.list":
    "Lista cupons (filtro opcional: status). Retorna id, name e benefit.text — pagina automaticamente. Use name ou benefit.text para localizar cupom citado pelo operador.",
  "coupons.create":
    "Cria cupom com name, type (singleCode|uniqueCode) e benefitText. O name é formatado automaticamente (ex: 'Reativação 15%' → REATIVACAO15; padrão: BEMVINDO10, VOLTASEMPRE).",
  "coupons.assignGroup":
    "Distribui cupom para todos os clientes de um grupo (groupId). Retorna createdCount.",
  "coupons.assignClient":
    "Gera uma instância do cupom para um cliente específico (clientId).",
  "coupons.assignInstance":
    "Associa instância disponível do cupom a um cliente (instanceId + clientId).",
  "coupons.deactivate":
    "Desativa cupom irreversivelmente. Operação destrutiva — exige confirmação.",
};

export function getOutputSpec(operationId: string): ToolOutputSpec {
  if (OVERRIDES[operationId]) return OVERRIDES[operationId];

  const [, action] = operationId.split(".");
  if (action === "list" || action === "search" || action === "inactive") {
    return LIST_OUTPUT;
  }
  if (
    action === "get" ||
    action === "create" ||
    action === "update" ||
    action === "reschedule" ||
    action === "confirm"
  ) {
    return ENTITY_OUTPUT;
  }
  if (action === "analytics" || action === "stats" || action === "insights") {
    return {
      summary: "Métricas e indicadores da operação",
      fields: [{ name: "metrics", type: "object", required: false }],
    };
  }

  return {
    summary: `Resposta da operação ${operationId}`,
    fields: [{ name: "data", type: "object", required: false }],
  };
}

export function getDescriptionOverride(
  operationId: string,
  fallback: string,
): string {
  return DESCRIPTION_OVERRIDES[operationId] ?? fallback;
}
