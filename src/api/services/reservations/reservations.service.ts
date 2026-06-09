import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { listInput } from "./reservations.schemas.js";
import type { createInput } from "./reservations.schemas.js";
import type { availabilityInput } from "./reservations.schemas.js";
import type { getInput } from "./reservations.schemas.js";
import type { updateInput } from "./reservations.schemas.js";
import type { confirmInput } from "./reservations.schemas.js";
import type { cancelInput } from "./reservations.schemas.js";
import type { rescheduleInput } from "./reservations.schemas.js";

export class ReservationsService {
  constructor(private readonly client: DionisioClient) {}

  async list(input: listInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["date","status","clientId"],
    );
    return this.client.get(buildUrl("/reservations", { path, query }));
  }

  async create(input: createInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(buildUrl("/reservations", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async availability(input: availabilityInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["date"],
    );
    return this.client.get(buildUrl("/reservations/availability", { path, query }));
  }

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/reservations/{id}", { path, query }));
  }

  async update(input: updateInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.patch(buildUrl("/reservations/{id}", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async confirm(input: confirmInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/reservations/{id}/confirm", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async cancel(input: cancelInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/reservations/{id}/cancel", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async reschedule(input: rescheduleInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/reservations/{id}/reschedule", { path, query }), Object.keys(body).length ? body : undefined);
  }
}
