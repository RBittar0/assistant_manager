import type { DionisioClient } from "../../dionisio-client.js";
import { fetchAllPages } from "../fetch-all-pages.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { listInput } from "./coupons.schemas.js";
import type { createInput } from "./coupons.schemas.js";
import type { analyticsInput } from "./coupons.schemas.js";
import type { instancesInput } from "./coupons.schemas.js";
import type { assignGroupInput } from "./coupons.schemas.js";
import type { assignClientInput } from "./coupons.schemas.js";
import type { assignInstanceInput } from "./coupons.schemas.js";
import type { deactivateInput } from "./coupons.schemas.js";
import type { getInput } from "./coupons.schemas.js";
import type { updateInput } from "./coupons.schemas.js";

export class CouponsService {
  constructor(private readonly client: DionisioClient) {}

  async list(input: listInput): Promise<unknown> {
    const { query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["status", "limit", "offset"],
    );

    return fetchAllPages(this.client, (offset, limit) =>
      buildUrl("/coupons", {
        query: { ...query, limit, offset },
      }),
    );
  }

  async create(input: createInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(
      buildUrl("/coupons", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }

  async analytics(input: analyticsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/coupons/{id}/analytics", { path, query }));
  }

  async instances(input: instancesInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      ["state", "limit", "offset"],
    );

    return fetchAllPages(this.client, (offset, limit) =>
      buildUrl("/coupons/{id}/instances", {
        path,
        query: { ...query, limit, offset },
      }),
    );
  }

  async assignGroup(input: assignGroupInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(
      buildUrl("/coupons/{id}/assign-group", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }

  async assignClient(input: assignClientInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(
      buildUrl("/coupons/{id}/assign-client", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }

  async assignInstance(input: assignInstanceInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id", "instanceId"],
      [],
    );
    return this.client.patch(
      buildUrl("/coupons/{id}/instances/{instanceId}", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }

  async deactivate(input: deactivateInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/coupons/{id}/deactivate", { path, query }));
  }

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/coupons/{id}", { path, query }));
  }

  async update(input: updateInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.patch(
      buildUrl("/coupons/{id}", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }
}
