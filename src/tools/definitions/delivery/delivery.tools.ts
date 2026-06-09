import type { DeliveryService } from "../../../api/services/delivery/delivery.service.js";
import * as schemas from "../../../api/services/delivery/delivery.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createDeliveryTools(service: DeliveryService): AgentTool[] {
  return [
    createApiTool({
      operationId: "delivery.getConfig",
      description: "Config de delivery (taxas, minimo, agendamento).",
      domain: "delivery",
      destructive: false,
      inputSchema: schemas.getConfigSchema,
      handler: (input) => service.getConfig(input),
    }),
    createApiTool({
      operationId: "delivery.updateConfig",
      description: "Atualiza config de delivery.",
      domain: "delivery",
      destructive: false,
      inputSchema: schemas.updateConfigSchema,
      handler: (input) => service.updateConfig(input),
    }),
    createApiTool({
      operationId: "delivery.neighborhoods",
      description: "Lista bairros atendidos e taxas.",
      domain: "delivery",
      destructive: false,
      inputSchema: schemas.neighborhoodsSchema,
      handler: (input) => service.neighborhoods(input),
    }),
    createApiTool({
      operationId: "delivery.currentPause",
      description: "Pausa de delivery ativa no momento.",
      domain: "delivery",
      destructive: false,
      inputSchema: schemas.currentPauseSchema,
      handler: (input) => service.currentPause(input),
    }),
    createApiTool({
      operationId: "delivery.createPause",
      description: "Cria uma pausa de delivery (interrompe pedidos).",
      domain: "delivery",
      destructive: true,
      inputSchema: schemas.createPauseSchema,
      handler: (input) => service.createPause(input),
    }),
    createApiTool({
      operationId: "delivery.endPause",
      description: "Encerra uma pausa de delivery.",
      domain: "delivery",
      destructive: false,
      inputSchema: schemas.endPauseSchema,
      handler: (input) => service.endPause(input),
    })
  ] as AgentTool[];
}
