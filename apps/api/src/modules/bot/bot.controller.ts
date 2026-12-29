import type { RequestHandler } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import {
  addCartItem,
  changeCartItem,
  clearCart,
  getCart,
  removeCartItem,
} from "./bot-cart.service.js";
import {
  getCustomerProfile,
  identifyCustomer,
  saveCustomerConsent,
} from "./bot-customers.service.js";
import { claimNotification, completeNotification } from "./bot-notifications.service.js";
import {
  cancelCustomerOrder,
  createCustomerOrder,
  getCustomerOrder,
  listCustomerOrders,
  markCustomerOrderReady,
  previewCustomerOrder,
  updateOrderStatusByAdmin,
} from "./bot-orders.service.js";
import { getPaymentMethods } from "./payment-methods.js";
import {
  addCartItemSchema,
  adminStatusSchema,
  cartItemActionSchema,
  cartItemParamsSchema,
  cartQuerySchema,
  clearCartSchema,
  consentSchema,
  createOrderSchema,
  customerCancelOrderSchema,
  customerOrderParamsSchema,
  customerOrdersQuerySchema,
  identifyCustomerSchema,
  notificationIdParamSchema,
  notificationResultSchema,
  orderPreviewSchema,
  readyOrderSchema,
  removeCartItemSchema,
  telegramQuerySchema,
} from "./bot.schemas.js";

export const identify: RequestHandler = asyncHandler(async (req, res) => {
  const input = identifyCustomerSchema.parse(req.body);
  const customer = await identifyCustomer(input);
  res.status(200).json({ data: customer });
});

export const me: RequestHandler = asyncHandler(async (req, res) => {
  const query = telegramQuerySchema.parse(req.query);
  const customer = await getCustomerProfile(query.telegramId);
  res.json({ data: customer });
});

export const consent: RequestHandler = asyncHandler(async (req, res) => {
  const input = consentSchema.parse(req.body);
  const customer = await saveCustomerConsent(input.telegramId, input.source);
  res.json({ data: customer });
});

export const paymentMethods: RequestHandler = asyncHandler(async (_req, res) => {
  res.json({ data: getPaymentMethods() });
});

export const showCart: RequestHandler = asyncHandler(async (req, res) => {
  const query = cartQuerySchema.parse(req.query);
  const cart = await getCart(query.telegramId, query.deliveryMethod);
  res.json({ data: cart });
});

export const addItem: RequestHandler = asyncHandler(async (req, res) => {
  const input = addCartItemSchema.parse(req.body);
  const cart = await addCartItem(input.telegramId, input.variantId, input.quantity);
  res.status(201).json({ data: cart });
});

export const changeItem: RequestHandler = asyncHandler(async (req, res) => {
  const { variantId } = cartItemParamsSchema.parse(req.params);
  const input = cartItemActionSchema.parse(req.body);
  const cart = await changeCartItem(input.telegramId, variantId, input.delta);
  res.json({ data: cart });
});

export const removeItem: RequestHandler = asyncHandler(async (req, res) => {
  const { variantId } = cartItemParamsSchema.parse(req.params);
  const input = removeCartItemSchema.parse(req.body);
  const cart = await removeCartItem(input.telegramId, variantId);
  res.json({ data: cart });
});

export const emptyCart: RequestHandler = asyncHandler(async (req, res) => {
  const input = clearCartSchema.parse(req.body);
  const cart = await clearCart(input.telegramId);
  res.json({ data: cart });
});

export const previewOrder: RequestHandler = asyncHandler(async (req, res) => {
  const input = orderPreviewSchema.parse(req.query);
  const data = await previewCustomerOrder(input);
  res.json({ data });
});

export const createOrder: RequestHandler = asyncHandler(async (req, res) => {
  const input = createOrderSchema.parse(req.body);
  const result = await createCustomerOrder(input);
  res.status(result.reused ? 200 : 201).json({
    data: result.order,
    meta: { reused: result.reused },
  });
});

export const listOrders: RequestHandler = asyncHandler(async (req, res) => {
  const query = customerOrdersQuerySchema.parse(req.query);
  const { telegramId, ...pagination } = query;
  const result = await listCustomerOrders(telegramId, pagination);
  res.json(result);
});

export const showOrder: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = customerOrderParamsSchema.parse(req.params);
  const query = telegramQuerySchema.parse(req.query);
  const order = await getCustomerOrder(query.telegramId, id);
  res.json({ data: order });
});

export const markReady: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = customerOrderParamsSchema.parse(req.params);
  const input = readyOrderSchema.parse(req.body ?? {});
  const result = await markCustomerOrderReady(id, { notifyCustomer: input.notifyCustomer });
  res.json({ data: result.order, meta: { alreadyReady: result.alreadyReady } });
});

export const updateStatus: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = customerOrderParamsSchema.parse(req.params);
  const input = adminStatusSchema.parse(req.body);
  const result = await updateOrderStatusByAdmin(id, input.status, {
    telegramId: input.actorTelegramId,
    name: input.actorName,
    reason: input.reason,
  });
  res.json({ data: result.order, meta: { changed: result.changed } });
});

export const cancelOrder: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = customerOrderParamsSchema.parse(req.params);
  const input = customerCancelOrderSchema.parse(req.body);
  const result = await cancelCustomerOrder(input.telegramId, id, input.reason);
  res.json({ data: result.order, meta: { changed: result.changed } });
});

export const claim: RequestHandler = asyncHandler(async (_req, res) => {
  const notification = await claimNotification();
  res.json({ data: notification });
});

export const complete: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = notificationIdParamSchema.parse(req.params);
  const input = notificationResultSchema.parse(req.body);
  const notification = await completeNotification(
    id,
    input.status,
    input.errorMessage,
    input.telegramMessageId,
  );
  res.json({ data: notification });
});
