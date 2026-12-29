import type { BotApiService } from "../../types/bot.js";
import { createCartApi } from "../api/cart.api.js";
import { createCustomerApi } from "../api/customer.api.js";
import type { HttpClient } from "../api/http-client.js";
import { createNotificationApi } from "../api/notification.api.js";
import { createOrderApi } from "../api/order.api.js";
import { paymentMethodsResponseSchema } from "../api/schemas.js";

export const createBotApiService = (http: HttpClient): BotApiService => {
  const customers = createCustomerApi(http);
  const cart = createCartApi(http);
  const orders = createOrderApi(http);
  const notifications = createNotificationApi(http);

  return {
    identify(identity) {
      return customers.identify(identity);
    },
    getCustomer(telegramId) {
      return customers.get(telegramId);
    },
    saveConsent(telegramId, source) {
      return customers.consent(telegramId, source);
    },
    async listPaymentMethods() {
      const response = await http.get("/api/v1/bot/payment-methods", paymentMethodsResponseSchema);
      return response.data;
    },
    previewOrder(telegramId, deliveryMethod) {
      return orders.preview(telegramId, deliveryMethod);
    },
    getCart(telegramId, deliveryMethod) {
      return cart.get(telegramId, deliveryMethod);
    },
    addToCart(telegramId, variantId, quantity) {
      return cart.add(telegramId, variantId, quantity);
    },
    changeCartItem(telegramId, variantId, delta) {
      return cart.change(telegramId, variantId, delta);
    },
    removeCartItem(telegramId, variantId) {
      return cart.remove(telegramId, variantId);
    },
    clearCart(telegramId) {
      return cart.clear(telegramId);
    },
    createOrder(payload) {
      return orders.create(payload);
    },
    listOrders(telegramId, page) {
      return orders.list(telegramId, page);
    },
    getOrder(telegramId, id) {
      return orders.get(telegramId, id);
    },
    updateOrderStatus(id, status, options) {
      return orders.updateStatus(id, status, options);
    },
    cancelOrder(telegramId, id, reason) {
      return orders.cancel(telegramId, id, reason);
    },
    markOrderReady(id, options) {
      return orders.markReady(id, options);
    },
    claimNotification() {
      return notifications.claim();
    },
    completeNotification(id, status, errorMessage, telegramMessageId) {
      return notifications.complete(id, status, errorMessage, telegramMessageId);
    },
  };
};
