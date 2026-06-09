import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { getConfigInput } from "./delivery.schemas.js";
import type { updateConfigInput } from "./delivery.schemas.js";
import type { neighborhoodsInput } from "./delivery.schemas.js";
import type { currentPauseInput } from "./delivery.schemas.js";
import type { createPauseInput } from "./delivery.schemas.js";
import type { endPauseInput } from "./delivery.schemas.js";

export class DeliveryService {
  constructor(private readonly client: DionisioClient) {}

  async getConfig(input: getConfigInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/delivery/config", { path, query }));
  }

  async updateConfig(input: updateConfigInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.put(buildUrl("/delivery/config", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async neighborhoods(input: neighborhoodsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/delivery/neighborhoods", { path, query }));
  }

  async currentPause(input: currentPauseInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/delivery/pauses/current", { path, query }));
  }

  async createPause(input: createPauseInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(buildUrl("/delivery/pauses", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async endPause(input: endPauseInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.delete(buildUrl("/delivery/pauses/{id}", { path, query }));
  }
}
