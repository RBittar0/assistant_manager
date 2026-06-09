import type { AnalyticsService } from "../../../api/services/analytics/analytics.service.js";
import * as schemas from "../../../api/services/analytics/analytics.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createAnalyticsTools(service: AnalyticsService): AgentTool[] {
  return [
    createApiTool({
      operationId: "analytics.revenue",
      description: "Receita no periodo (periodStart, periodEnd em ms) + por dia.",
      domain: "analytics",
      destructive: false,
      inputSchema: schemas.revenueSchema,
      handler: (input) => service.revenue(input),
    }),
    createApiTool({
      operationId: "analytics.orders",
      description: "Metricas de pedidos no periodo.",
      domain: "analytics",
      destructive: false,
      inputSchema: schemas.ordersSchema,
      handler: (input) => service.orders(input),
    }),
    createApiTool({
      operationId: "analytics.reservations",
      description: "Metricas de reservas no periodo (no-show rate).",
      domain: "analytics",
      destructive: false,
      inputSchema: schemas.reservationsSchema,
      handler: (input) => service.reservations(input),
    }),
    createApiTool({
      operationId: "analytics.conversations",
      description: "Metricas de conversas (IA vs humano) no periodo.",
      domain: "analytics",
      destructive: false,
      inputSchema: schemas.conversationsSchema,
      handler: (input) => service.conversations(input),
    }),
    createApiTool({
      operationId: "analytics.couponReturns",
      description: "Retorno de cupons no periodo (gerados, usados).",
      domain: "analytics",
      destructive: false,
      inputSchema: schemas.couponReturnsSchema,
      handler: (input) => service.couponReturns(input),
    }),
    createApiTool({
      operationId: "analytics.topItems",
      description: "Itens mais vendidos no periodo (limit).",
      domain: "analytics",
      destructive: false,
      inputSchema: schemas.topItemsSchema,
      handler: (input) => service.topItems(input),
    })
  ] as AgentTool[];
}
