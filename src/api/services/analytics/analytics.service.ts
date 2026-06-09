import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
import type { revenueInput } from "./analytics.schemas.js";
import type { ordersInput } from "./analytics.schemas.js";
import type { reservationsInput } from "./analytics.schemas.js";
import type { conversationsInput } from "./analytics.schemas.js";
import type { couponReturnsInput } from "./analytics.schemas.js";
import type { topItemsInput } from "./analytics.schemas.js";

export class AnalyticsService {
  constructor(private readonly client: DionisioClient) {}

  async revenue(input: revenueInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/analytics/revenue", { path, query }));
  }

  async orders(input: ordersInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/analytics/orders", { path, query }));
  }

  async reservations(input: reservationsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/analytics/reservations", { path, query }));
  }

  async conversations(input: conversationsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/analytics/conversations", { path, query }));
  }

  async couponReturns(input: couponReturnsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/analytics/coupon-returns", { path, query }));
  }

  async topItems(input: topItemsInput): Promise<unknown> {
    const { path, query } = splitInput(
      input as Record<string, unknown>,
      [],
      [],
    );
    return this.client.get(buildUrl("/analytics/top-items", { path, query }));
  }
}
