import type { DionisioClient } from "../dionisio-client.js";
import { ClientsService } from "./clients/clients.service.js";
import { ReservationsService } from "./reservations/reservations.service.js";
import { OrdersService } from "./orders/orders.service.js";
import { CouponsService } from "./coupons/coupons.service.js";
import { PromotionsService } from "./promotions/promotions.service.js";
import { DeliveryService } from "./delivery/delivery.service.js";
import { IfoodService } from "./ifood/ifood.service.js";
import { StoreService } from "./store/store.service.js";
import { AnalyticsService } from "./analytics/analytics.service.js";

export class DionisioServices {
  readonly clients: ClientsService;
  readonly reservations: ReservationsService;
  readonly orders: OrdersService;
  readonly coupons: CouponsService;
  readonly promotions: PromotionsService;
  readonly delivery: DeliveryService;
  readonly ifood: IfoodService;
  readonly store: StoreService;
  readonly analytics: AnalyticsService;

  constructor(client: DionisioClient) {
    this.clients = new ClientsService(client);
    this.reservations = new ReservationsService(client);
    this.orders = new OrdersService(client);
    this.coupons = new CouponsService(client);
    this.promotions = new PromotionsService(client);
    this.delivery = new DeliveryService(client);
    this.ifood = new IfoodService(client);
    this.store = new StoreService(client);
    this.analytics = new AnalyticsService(client);
  }
}
