import type { CouponsService } from "../../../api/services/coupons/coupons.service.js";
import * as schemas from "../../../api/services/coupons/coupons.schemas.js";
import { formatCouponName } from "../../../utils/coupon-name.js";
import { logger } from "../../../utils/logger.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createCouponsTools(service: CouponsService): AgentTool[] {
  return [
    createApiTool({
      operationId: "coupons.list",
      description: "Lista cupons (filtro: status). Retorna todas as páginas automaticamente.",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.listSchema,
      handler: (input) => service.list(input),
    }),
    createApiTool({
      operationId: "coupons.create",
      description: "Cria cupom (name, type, benefitText).",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.createSchema,
      handler: (input) => {
        const name = formatCouponName(input.name);
        if (name !== input.name) {
          logger.info("Nome do cupom formatado", {
            original: input.name,
            formatted: name,
          });
        }
        return service.create({ ...input, name });
      },
    }),
    createApiTool({
      operationId: "coupons.analytics",
      description: "Metricas do cupom (gerados, usados, taxa de uso).",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.analyticsSchema,
      handler: (input) => service.analytics(input),
    }),
    createApiTool({
      operationId: "coupons.instances",
      description: "Lista instancias/codigos do cupom (filtro: state). Retorna todas as páginas automaticamente.",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.instancesSchema,
      handler: (input) => service.instances(input),
    }),
    createApiTool({
      operationId: "coupons.assignGroup",
      description: "Gera instancias do cupom para cada cliente de um grupo (body: groupId).",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.assignGroupSchema,
      handler: (input) => service.assignGroup(input),
    }),
    createApiTool({
      operationId: "coupons.assignClient",
      description: "Gera uma instancia do cupom para um cliente (body: clientId).",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.assignClientSchema,
      handler: (input) => service.assignClient(input),
    }),
    createApiTool({
      operationId: "coupons.assignInstance",
      description: "Associa uma instancia disponivel do cupom a um cliente (body: clientId).",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.assignInstanceSchema,
      handler: (input) => service.assignInstance(input),
    }),
    createApiTool({
      operationId: "coupons.deactivate",
      description: "Desativa um cupom (irreversivel).",
      domain: "cupons",
      destructive: true,
      inputSchema: schemas.deactivateSchema,
      handler: (input) => service.deactivate(input),
    }),
    createApiTool({
      operationId: "coupons.get",
      description: "Detalhe de um cupom.",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "coupons.update",
      description: "Atualiza campos de um cupom.",
      domain: "cupons",
      destructive: false,
      inputSchema: schemas.updateSchema,
      handler: (input) => service.update(input),
    })
  ] as AgentTool[];
}
