import type { AgentTool } from "../../types/tool.js";
import type { DionisioServices } from "../../api/services/index.js";
import { createClientsTools } from "../definitions/clients/clients.tools.js";
import { createReservationsTools } from "../definitions/reservations/reservations.tools.js";
import { createOrdersTools } from "../definitions/orders/orders.tools.js";
import { createCouponsTools } from "../definitions/coupons/coupons.tools.js";
import { createPromotionsTools } from "../definitions/promotions/promotions.tools.js";
import { createDeliveryTools } from "../definitions/delivery/delivery.tools.js";
import { createIfoodTools } from "../definitions/ifood/ifood.tools.js";
import { createStoreTools } from "../definitions/store/store.tools.js";
import { createAnalyticsTools } from "../definitions/analytics/analytics.tools.js";

export function createAllTools(services: DionisioServices): AgentTool[] {
  return [
  ...createClientsTools(services.clients),
  ...createReservationsTools(services.reservations),
  ...createOrdersTools(services.orders),
  ...createCouponsTools(services.coupons),
  ...createPromotionsTools(services.promotions),
  ...createDeliveryTools(services.delivery),
  ...createIfoodTools(services.ifood),
  ...createStoreTools(services.store),
  ...createAnalyticsTools(services.analytics),
  ];
}
