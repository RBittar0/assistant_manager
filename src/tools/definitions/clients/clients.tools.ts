import type { ClientsService } from "../../../api/services/clients/clients.service.js";
import * as schemas from "../../../api/services/clients/clients.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createClientsTools(service: ClientsService): AgentTool[] {
  return [
    createApiTool({
      operationId: "clients.list",
      description: "Lista clientes (filtros: q, groupId). Retorna todas as paginas automaticamente.",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.listSchema,
      handler: (input) => service.list(input),
    }),
    createApiTool({
      operationId: "clients.create",
      description: "Cria um cliente",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.createSchema,
      handler: (input) => service.create(input),
    }),
    createApiTool({
      operationId: "clients.search",
      description: "Busca clientes por telefone ou nome",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.searchSchema,
      handler: (input) => service.search(input),
    }),
    createApiTool({
      operationId: "clients.topSpenders",
      description: "Ranking por gasto (period, minSpent). Retorna spent e couponsUsed por cliente.",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.topSpendersSchema,
      handler: (input) => service.topSpenders(input),
    }),
    createApiTool({
      operationId: "clients.inactive",
      description: "Clientes sem visita ha N dias",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.inactiveSchema,
      handler: (input) => service.inactive(input),
    }),
    createApiTool({
      operationId: "clients.listGroups",
      description: "Lista grupos de clientes (com contagem de membros)",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.listGroupsSchema,
      handler: (input) => service.listGroups(input),
    }),
    createApiTool({
      operationId: "clients.createGroup",
      description:
        "Cria grupo de clientes estatico ou dinamico via rules (ex: inactiveDays). Membership = membros manuais UNIAO clientes que casam com TODAS as rules.",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.createGroupSchema,
      handler: (input) => service.createGroup(input),
    }),
    createApiTool({
      operationId: "clients.addGroupMembers",
      description: "Adiciona clientes manualmente a um grupo existente",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.addGroupMembersSchema,
      handler: (input) => service.addGroupMembers(input),
    }),
    createApiTool({
      operationId: "clients.get",
      description: "Detalhe de um cliente",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "clients.update",
      description: "Atualiza campos de um cliente",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.updateSchema,
      handler: (input) => service.update(input),
    }),
    createApiTool({
      operationId: "clients.insights",
      description: "Metricas derivadas do cliente",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.insightsSchema,
      handler: (input) => service.insights(input),
    }),
    createApiTool({
      operationId: "clients.reservations",
      description: "Reservas de um cliente",
      domain: "clientes",
      destructive: false,
      inputSchema: schemas.reservationsSchema,
      handler: (input) => service.reservations(input),
    })
  ] as AgentTool[];
}
