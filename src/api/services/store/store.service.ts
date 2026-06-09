import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { getInput } from "./store.schemas.js";
import type { updateInput } from "./store.schemas.js";
import type { getHoursInput } from "./store.schemas.js";
import type { updateHoursInput } from "./store.schemas.js";
import type { membersInput } from "./store.schemas.js";
import type { featuresInput } from "./store.schemas.js";

export class StoreService {
  constructor(private readonly client: DionisioClient) {}

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/store", { path, query }));
  }

  async update(input: updateInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.put(buildUrl("/store", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async getHours(input: getHoursInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/store/hours", { path, query }));
  }

  async updateHours(input: updateHoursInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.put(buildUrl("/store/hours", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async members(input: membersInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/store/members", { path, query }));
  }

  async features(input: featuresInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/store/features", { path, query }));
  }
}
