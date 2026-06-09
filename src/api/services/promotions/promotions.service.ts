import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { listInput } from "./promotions.schemas.js";
import type { createInput } from "./promotions.schemas.js";
import type { analyticsInput } from "./promotions.schemas.js";
import type { getInput } from "./promotions.schemas.js";
import type { updateInput } from "./promotions.schemas.js";
import type { deleteInput } from "./promotions.schemas.js";

export class PromotionsService {
  constructor(private readonly client: DionisioClient) {}

  async list(input: listInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/promotions", { path, query }));
  }

  async create(input: createInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(buildUrl("/promotions", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async analytics(input: analyticsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/promotions/{id}/analytics", { path, query }));
  }

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/promotions/{id}", { path, query }));
  }

  async update(input: updateInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.put(buildUrl("/promotions/{id}", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async delete(input: deleteInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.delete(buildUrl("/promotions/{id}", { path, query }));
  }
}
