import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { merchantsInput } from "./ifood.schemas.js";
import type { listInput } from "./ifood.schemas.js";
import type { getInput } from "./ifood.schemas.js";
import type { confirmInput } from "./ifood.schemas.js";
import type { dispatchInput } from "./ifood.schemas.js";
import type { cancelInput } from "./ifood.schemas.js";

export class IfoodService {
  constructor(private readonly client: DionisioClient) {}

  async merchants(input: merchantsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/ifood/merchants", { path, query }));
  }

  async list(input: listInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["date", "status", "limit", "offset"],
    );
    return this.client.get(buildUrl("/ifood/orders", { path, query }));
  }

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/ifood/orders/{id}", { path, query }));
  }

  async confirm(input: confirmInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/ifood/orders/{id}/confirm", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async dispatch(input: dispatchInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/ifood/orders/{id}/dispatch", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async cancel(input: cancelInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.post(buildUrl("/ifood/orders/{id}/cancel", { path, query }), Object.keys(body).length ? body : undefined);
  }
}
