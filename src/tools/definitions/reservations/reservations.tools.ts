import type { ReservationsService } from "../../../api/services/reservations/reservations.service.js";
import * as schemas from "../../../api/services/reservations/reservations.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function createReservationsTools(service: ReservationsService): AgentTool[] {
  return [
    createApiTool({
      operationId: "reservations.list",
      description: "Lista reservas",
      domain: "reservas",
      destructive: false,
      inputSchema: schemas.listSchema,
      handler: (input) => service.list(input),
    }),
    createApiTool({
      operationId: "reservations.create",
      description: "Cria uma reserva",
      domain: "reservas",
      destructive: false,
      inputSchema: schemas.createSchema,
      handler: (input) => service.create(input),
    }),
    createApiTool({
      operationId: "reservations.availability",
      description: "Disponibilidade por slot numa data",
      domain: "reservas",
      destructive: false,
      inputSchema: schemas.availabilitySchema,
      handler: (input) => service.availability(input),
    }),
    createApiTool({
      operationId: "reservations.get",
      description: "Detalhe de uma reserva",
      domain: "reservas",
      destructive: false,
      inputSchema: schemas.getSchema,
      handler: (input) => service.get(input),
    }),
    createApiTool({
      operationId: "reservations.update",
      description: "Atualiza campos de uma reserva",
      domain: "reservas",
      destructive: false,
      inputSchema: schemas.updateSchema,
      handler: (input) => service.update(input),
    }),
    createApiTool({
      operationId: "reservations.confirm",
      description: "Confirma uma reserva",
      domain: "reservas",
      destructive: false,
      inputSchema: schemas.confirmSchema,
      handler: (input) => service.confirm(input),
    }),
    createApiTool({
      operationId: "reservations.cancel",
      description: "Cancela uma reserva (irreversivel)",
      domain: "reservas",
      destructive: true,
      inputSchema: schemas.cancelSchema,
      handler: (input) => service.cancel(input),
    }),
    createApiTool({
      operationId: "reservations.reschedule",
      description: "Remarca uma reserva para novo horario",
      domain: "reservas",
      destructive: true,
      inputSchema: schemas.rescheduleSchema,
      handler: (input) => service.reschedule(input),
    })
  ] as AgentTool[];
}
