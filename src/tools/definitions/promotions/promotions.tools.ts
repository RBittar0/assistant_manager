import type { PromotionsService } from "../../../api/services/promotions/promotions.service.js";
import * as schemas from "../../../api/services/promotions/promotions.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createPromotionsTools(service: PromotionsService): AgentTool[] {
  return [
    createApiTool({
      operationId: "promotions.list",
      description: "Lista promocoes (filtros: status, discountType).",
      domain: "promocoes",
      destructive: false,
      inputSchema: schemas.listSchema,
      handler: (input) => service.list(input),
    }),
    createApiTool({
      operationId: "promotions.create",
      description: "Cria promocao (name, discountType, discountValue, validFrom/Until).",
      domain: "promocoes",
      destructive: false,
      inputSchema: schemas.createSchema,
      handler: (input) => service.create(input),
    }),
    createApiTool({
      operationId: "promotions.analytics",
      description: "Metricas de uso da promocao.",
      domain: "promocoes",
      destructive: false,
      inputSchema: schemas.analyticsSchema,
      handler: (input) => service.analytics(input),
    }),
    createApiTool({
      operationId: "promotions.get",
      description: "Detalhe de uma promocao.",
      domain: "promocoes",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "promotions.update",
      description: "Atualiza campos de uma promocao.",
      domain: "promocoes",
      destructive: false,
      inputSchema: schemas.updateSchema,
      handler: (input) => service.update(input),
    }),
    createApiTool({
      operationId: "promotions.delete",
      description: "Remove uma promocao (irreversivel).",
      domain: "promocoes",
      destructive: true,
      inputSchema: schemas.deleteSchema,
      handler: (input) => service.delete(input),
    })
  ] as AgentTool[];
}
