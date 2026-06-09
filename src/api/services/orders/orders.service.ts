import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { listInput } from "./orders.schemas.js";
import type { createInput } from "./orders.schemas.js";
import type { statsInput } from "./orders.schemas.js";
import type { getInput } from "./orders.schemas.js";
import type { updateStatusInput } from "./orders.schemas.js";
import type { cancelInput } from "./orders.schemas.js";

export class OrdersService {
  constructor(private readonly client: DionisioClient) {}

  async list(input: listInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/orders", { path, query }));
  }

  async create(input: createInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(buildUrl("/orders", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async stats(input: statsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/orders/stats", { path, query }));
  }

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/orders/{id}", { path, query }));
  }

  async updateStatus(input: updateStatusInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.patch(buildUrl("/orders/{id}/status", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async cancel(input: cancelInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(buildUrl("/orders/{id}/cancel", { path, query }), Object.keys(body).length ? body : undefined);
  }
}
