import type { IfoodService } from "../../../api/services/ifood/ifood.service.js";
import * as schemas from "../../../api/services/ifood/ifood.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createIfoodTools(service: IfoodService): AgentTool[] {
  return [
    createApiTool({
      operationId: "ifood.merchants",
      description: "Lista merchants iFood da loja.",
      domain: "ifood",
      destructive: false,
      inputSchema: schemas.merchantsSchema,
      handler: (input) => service.merchants(input),
    }),
    createApiTool({
      operationId: "ifood.list",
      description: "Lista pedidos iFood (filtros: date, status, limit, offset).",
      domain: "ifood",
      destructive: false,
      inputSchema: schemas.listSchema,
      handler: (input) => service.list(input),
    }),
    createApiTool({
      operationId: "ifood.get",
      description: "Detalhe de um pedido iFood.",
      domain: "ifood",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "ifood.confirm",
      description: "Confirma um pedido iFood (PENDING -> CONFIRMED).",
      domain: "ifood",
      destructive: false,
      inputSchema: schemas.confirmSchema,
      handler: (input) => service.confirm(input),
    }),
    createApiTool({
      operationId: "ifood.dispatch",
      description: "Despacha um pedido iFood para entrega.",
      domain: "ifood",
      destructive: false,
      inputSchema: schemas.dispatchSchema,
      handler: (input) => service.dispatch(input),
    }),
    createApiTool({
      operationId: "ifood.cancel",
      description: "Solicita cancelamento de um pedido iFood (irreversivel).",
      domain: "ifood",
      destructive: true,
      inputSchema: schemas.cancelSchema,
      handler: (input) => service.cancel(input),
    })
  ] as AgentTool[];
}
