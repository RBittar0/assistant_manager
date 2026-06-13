import type { DionisioClient } from "../../dionisio-client.js";
import { fetchAllPages } from "../fetch-all-pages.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { listInput } from "./clients.schemas.js";
import type { createInput } from "./clients.schemas.js";
import type { searchInput } from "./clients.schemas.js";
import type { topSpendersInput } from "./clients.schemas.js";
import type { inactiveInput } from "./clients.schemas.js";
import type { getInput } from "./clients.schemas.js";
import type { updateInput } from "./clients.schemas.js";
import type { insightsInput } from "./clients.schemas.js";
import type { reservationsInput } from "./clients.schemas.js";
import type { listGroupsInput } from "./clients.schemas.js";
import type { createGroupInput } from "./clients.schemas.js";
import type { addGroupMembersInput } from "./clients.schemas.js";

export class ClientsService {
  constructor(private readonly client: DionisioClient) {}

  async list(input: listInput): Promise<unknown> {
    const { query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["q", "groupId", "limit", "offset"],
    );

    return fetchAllPages(this.client, (offset, limit) =>
      buildUrl("/clients", {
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
    return this.client.post(buildUrl("/clients", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async search(input: searchInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["phone","name"],
    );
    return this.client.get(buildUrl("/clients/search", { path, query }));
  }

  async topSpenders(input: topSpendersInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["period","minSpent","limit"],
    );
    return this.client.get(buildUrl("/clients/top-spenders", { path, query }));
  }

  async inactive(input: inactiveInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      ["days"],
    );
    return this.client.get(buildUrl("/clients/inactive", { path, query }));
  }

  async get(input: getInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/clients/{id}", { path, query }));
  }

  async update(input: updateInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.patch(buildUrl("/clients/{id}", { path, query }), Object.keys(body).length ? body : undefined);
  }

  async insights(input: insightsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/clients/{id}/insights", { path, query }));
  }

  async reservations(input: reservationsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      ["id"],
      [],
    );
    return this.client.get(buildUrl("/clients/{id}/reservations", { path, query }));
  }

  async listGroups(input: listGroupsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/clients/groups", { path, query }));
  }

  async createGroup(input: createGroupInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.post(
      buildUrl("/clients/groups", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }

  async addGroupMembers(input: addGroupMembersInput): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ["groupId"],
      [],
    );
    return this.client.post(
      buildUrl("/clients/groups/{groupId}/members", { path, query }),
      Object.keys(body).length ? body : undefined,
    );
  }
}
