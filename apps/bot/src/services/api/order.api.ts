import type { HttpClient } from "./http-client.js";
import {
  orderListResponseSchema,
  orderPreviewResponseSchema,
  orderResponseSchema,
  type Order,
  type OrderPreview,
  type PaginationMeta,
} from "./schemas.js";

export interface CreateOrderPayload {
  telegramId: string;
  idempotencyKey: string;
  deliveryMethod: "PICKUP" | "DELIVERY";
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  deliveryCity?: string;
  deliveryNotes?: string;
  paymentMethodCode?: string;
  acceptDataConsent?: boolean;
  confirmPricingChanges?: boolean;
}

export interface OrdersPage {
  data: Order[];
  meta: PaginationMeta;
}

export interface OrderChangeResult {
  order: Order;
  changed: boolean;
}

export type AdminOrderStatus =
  "CONFIRMED" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "REJECTED" | "CANCELLED";

export interface OrderApi {
  create(payload: CreateOrderPayload): Promise<{ order: Order; reused: boolean }>;
  preview(telegramId: string, deliveryMethod: "PICKUP" | "DELIVERY"): Promise<OrderPreview>;
  list(telegramId: string, page?: number, limit?: number): Promise<OrdersPage>;
  get(telegramId: string, id: string): Promise<Order>;
  markReady(
    id: string,
    options?: { notifyCustomer?: boolean },
  ): Promise<{ order: Order; alreadyReady: boolean }>;
  updateStatus(
    id: string,
    status: AdminOrderStatus,
    options?: {
      actorTelegramId?: string;
      actorName?: string;
      reason?: string;
    },
  ): Promise<OrderChangeResult>;
  cancel(telegramId: string, id: string, reason?: string): Promise<OrderChangeResult>;
}

export const createOrderApi = (http: HttpClient): OrderApi => ({
  async create(payload) {
    const response = await http.post("/api/v1/bot/orders", payload, orderResponseSchema);
    return { order: response.data, reused: response.meta?.reused ?? false };
  },
  async preview(telegramId, deliveryMethod) {
    const response = await http.get("/api/v1/bot/orders/preview", orderPreviewResponseSchema, {
      telegramId,
      deliveryMethod,
    });
    return response.data;
  },
  list(telegramId, page = 1, limit = 5) {
    return http.get("/api/v1/bot/orders", orderListResponseSchema, {
      telegramId,
      page,
      limit,
    });
  },
  async get(telegramId, id) {
    const response = await http.get(
      `/api/v1/bot/orders/${encodeURIComponent(id)}`,
      orderResponseSchema,
      { telegramId },
    );
    return response.data;
  },
  async markReady(id, options = {}) {
    const response = await http.post(
      `/api/v1/bot/orders/${encodeURIComponent(id)}/ready`,
      { notifyCustomer: options.notifyCustomer },
      orderResponseSchema,
    );
    return { order: response.data, alreadyReady: response.meta?.alreadyReady ?? false };
  },
  async updateStatus(id, status, options = {}) {
    const response = await http.post(
      `/api/v1/bot/orders/${encodeURIComponent(id)}/status`,
      {
        status,
        actorTelegramId: options.actorTelegramId,
        actorName: options.actorName,
        reason: options.reason,
      },
      orderResponseSchema,
    );
    return { order: response.data, changed: response.meta?.changed ?? false };
  },
  async cancel(telegramId, id, reason) {
    const response = await http.post(
      `/api/v1/bot/orders/${encodeURIComponent(id)}/cancel`,
      { telegramId, reason },
      orderResponseSchema,
    );
    return { order: response.data, changed: response.meta?.changed ?? false };
  },
});
