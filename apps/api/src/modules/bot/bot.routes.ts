import { Router } from "express";

import { rateLimitByName } from "../../lib/rate-limit.js";
import { authenticateBotService } from "../../middlewares/bot-auth.js";
import {
  addItem,
  cancelOrder,
  changeItem,
  claim,
  complete,
  consent,
  createOrder,
  emptyCart,
  identify,
  listOrders,
  markReady,
  me,
  paymentMethods,
  previewOrder,
  removeItem,
  showCart,
  showOrder,
  updateStatus,
} from "./bot.controller.js";

export const botRouter = Router();

botRouter.use(authenticateBotService);
botRouter.use(rateLimitByName("botIp"));

botRouter.post("/customers/identify", rateLimitByName("botWrite"), identify);
botRouter.get("/customers/me", me);
botRouter.post("/customers/consent", rateLimitByName("botWrite"), consent);
botRouter.get("/payment-methods", paymentMethods);

botRouter.get("/cart", showCart);
botRouter.post("/cart/items", rateLimitByName("botWrite"), addItem);
botRouter.post("/cart/items/:variantId/change", rateLimitByName("botWrite"), changeItem);
botRouter.delete("/cart/items/:variantId", rateLimitByName("botWrite"), removeItem);
botRouter.delete("/cart", rateLimitByName("botWrite"), emptyCart);

botRouter.get("/orders/preview", previewOrder);
botRouter.post("/orders", rateLimitByName("botOrderCreate"), createOrder);
botRouter.get("/orders", listOrders);
botRouter.get("/orders/:id", showOrder);
botRouter.post("/orders/:id/ready", rateLimitByName("botOrderUpdate"), markReady);
botRouter.post("/orders/:id/status", rateLimitByName("botOrderUpdate"), updateStatus);
botRouter.post("/orders/:id/cancel", rateLimitByName("botOrderUpdate"), cancelOrder);

botRouter.post("/notifications/claim", rateLimitByName("botNotification"), claim);
botRouter.post("/notifications/:id", rateLimitByName("botNotification"), complete);
