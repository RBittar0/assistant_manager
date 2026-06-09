import type { StoreService } from "../../../api/services/store/store.service.js";
import * as schemas from "../../../api/services/store/store.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createStoreTools(service: StoreService): AgentTool[] {
  return [
    createApiTool({
      operationId: "store.get",
      description: "Dados da loja (nome, endereco, plano, pagamentos).",
      domain: "loja",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "store.update",
      description: "Atualiza dados da loja.",
      domain: "loja",
      destructive: false,
      inputSchema: schemas.updateSchema,
      handler: (input) => service.update(input),
    }),
    createApiTool({
      operationId: "store.getHours",
      description: "Horarios de funcionamento por dia.",
      domain: "loja",
      destructive: false,
      inputSchema: schemas.getHoursSchema,
      handler: (input) => service.getHours(input),
    }),
    createApiTool({
      operationId: "store.updateHours",
      description: "Atualiza horarios (body: workingHours).",
      domain: "loja",
      destructive: false,
      inputSchema: schemas.updateHoursSchema,
      handler: (input) => service.updateHours(input),
    }),
    createApiTool({
      operationId: "store.members",
      description: "Lista membros/equipe e papeis.",
      domain: "loja",
      destructive: false,
      inputSchema: schemas.membersSchema,
      handler: (input) => service.members(input),
    }),
    createApiTool({
      operationId: "store.features",
      description: "Feature flags / integracoes ativas da loja.",
      domain: "loja",
      destructive: false,
      inputSchema: schemas.featuresSchema,
      handler: (input) => service.features(input),
    })
  ] as AgentTool[];
}
