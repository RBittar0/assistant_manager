import type { OrdersService } from "../../../api/services/orders/orders.service.js";
import * as schemas from "../../../api/services/orders/orders.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createOrdersTools(service: OrdersService): AgentTool[] {
  return [
    createApiTool({
      operationId: "orders.list",
      description: "Lista pedidos (filtros: date, status, type, clientId, limit, offset).",
      domain: "pedidos",
      destructive: false,
      inputSchema: schemas.listSchema,
      handler: (input) => service.list(input),
    }),
    createApiTool({
      operationId: "orders.create",
      description: "Cria pedido (items[{productId,quantity}], type, clientId, paymentMethod).",
      domain: "pedidos",
      destructive: false,
      inputSchema: schemas.createSchema,
      handler: (input) => service.create(input),
    }),
    createApiTool({
      operationId: "orders.stats",
      description: "Estatisticas de pedidos no periodo (periodStart, periodEnd em ms).",
      domain: "pedidos",
      destructive: false,
      inputSchema: schemas.statsSchema,
      handler: (input) => service.stats(input),
    }),
    createApiTool({
      operationId: "orders.get",
      description: "Detalhe de um pedido.",
      domain: "pedidos",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "orders.updateStatus",
      description: "Atualiza status do pedido (body: status).",
      domain: "pedidos",
      destructive: false,
      inputSchema: schemas.updateStatusSchema,
      handler: (input) => service.updateStatus(input),
    }),
    createApiTool({
      operationId: "orders.cancel",
      description: "Cancela um pedido (irreversivel).",
      domain: "pedidos",
      destructive: true,
      inputSchema: schemas.cancelSchema,
      handler: (input) => service.cancel(input),
    })
  ] as AgentTool[];
}
