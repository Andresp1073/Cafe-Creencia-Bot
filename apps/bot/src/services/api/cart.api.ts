import type { HttpClient } from "./http-client.js";
import { cartResponseSchema, type Cart } from "./schemas.js";

export interface CartApi {
  get(telegramId: string, deliveryMethod?: "PICKUP" | "DELIVERY"): Promise<Cart>;
  add(telegramId: string, variantId: string, quantity?: number): Promise<Cart>;
  change(telegramId: string, variantId: string, delta: 1 | -1): Promise<Cart>;
  remove(telegramId: string, variantId: string): Promise<Cart>;
  clear(telegramId: string): Promise<Cart>;
}

export const createCartApi = (http: HttpClient): CartApi => ({
  async get(telegramId, deliveryMethod) {
    const response = await http.get("/api/v1/bot/cart", cartResponseSchema, {
      telegramId,
      deliveryMethod,
    });
    return response.data;
  },
  async add(telegramId, variantId, quantity = 1) {
    const response = await http.post(
      "/api/v1/bot/cart/items",
      { telegramId, variantId, quantity },
      cartResponseSchema,
    );
    return response.data;
  },
  async change(telegramId, variantId, delta) {
    const response = await http.post(
      `/api/v1/bot/cart/items/${encodeURIComponent(variantId)}/change`,
      { telegramId, delta },
      cartResponseSchema,
    );
    return response.data;
  },
  async remove(telegramId, variantId) {
    const response = await http.delete(
      `/api/v1/bot/cart/items/${encodeURIComponent(variantId)}`,
      cartResponseSchema,
      { telegramId },
    );
    return response.data;
  },
  async clear(telegramId) {
    const response = await http.delete("/api/v1/bot/cart", cartResponseSchema, { telegramId });
    return response.data;
  },
});
