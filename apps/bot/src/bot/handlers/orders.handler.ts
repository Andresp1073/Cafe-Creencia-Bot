import type { Context } from "telegraf";

import { extractTelegramIdentity } from "../../services/customers/customer-identity.js";
import { ApiError } from "../../services/api/http-client.js";
import type { BotApiService, HandlerDependencies } from "../../types/bot.js";
import { parsePage } from "../../utils/callback-data.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { buildFallbackView } from "../views/main.view.js";
import {
  buildOrderCancelConfirmView,
  buildOrderDetailView,
  buildOrderNotFoundView,
  buildOrdersView,
} from "../views/orders.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

const isOrderNotFound = (error: unknown): boolean =>
  error instanceof ApiError && (error.code === "NOT_FOUND" || error.status === 404);

const replyOrderNotFound = async (ctx: Context): Promise<void> => {
  await answerCallback(ctx, "Pedido no encontrado");
  await sendView(ctx, buildOrderNotFoundView());
};

const requireApi = (dependencies: HandlerDependencies): BotApiService => {
  if (!dependencies.api) {
    throw new Error("El servicio interno del bot no esta configurado");
  }

  return dependencies.api;
};

export const handleOrders = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const api = requireApi(dependencies);
    const identity = extractTelegramIdentity(ctx.from);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    await api.identify(identity);
    const page = parsePage(readMatch(ctx, 1)) ?? 1;
    const orders = await api.listOrders(identity.telegramId, page);
    await sendView(ctx, buildOrdersView(orders.data, orders.meta.page, orders.meta.totalPages));
  });

export const handleOrderDetail = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1)) ?? 1;
    const orderId = readMatch(ctx, 2);
    const api = requireApi(dependencies);

    if (!orderId) {
      await answerCallback(ctx, "Opcion no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    const identity = extractTelegramIdentity(ctx.from);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    await api.identify(identity);
    let order: Awaited<ReturnType<BotApiService["getOrder"]>>;
    try {
      order = await api.getOrder(identity.telegramId, orderId);
    } catch (error) {
      if (!isOrderNotFound(error)) throw error;
      await replyOrderNotFound(ctx);
      return;
    }
    await answerCallback(ctx);
    await sendView(ctx, buildOrderDetailView(order, page));
  });

export const handleOrderCancelPrompt = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1)) ?? 1;
    const orderId = readMatch(ctx, 2);
    const api = requireApi(dependencies);

    if (!orderId) {
      await answerCallback(ctx, "Opcion no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    const identity = extractTelegramIdentity(ctx.from);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    await api.identify(identity);
    let order: Awaited<ReturnType<BotApiService["getOrder"]>>;
    try {
      order = await api.getOrder(identity.telegramId, orderId);
    } catch (error) {
      if (!isOrderNotFound(error)) throw error;
      await replyOrderNotFound(ctx);
      return;
    }

    if (order.status !== "PENDING") {
      await answerCallback(ctx, "Solo puedes cancelar mientras el pedido esta Recibido");
      await sendView(ctx, buildOrderDetailView(order, page));
      return;
    }

    await answerCallback(ctx);
    await sendView(ctx, buildOrderCancelConfirmView(order, page));
  });

export const handleOrderCancelConfirm = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1)) ?? 1;
    const orderId = readMatch(ctx, 2);
    const api = requireApi(dependencies);

    if (!orderId) {
      await answerCallback(ctx, "Opcion no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    const identity = extractTelegramIdentity(ctx.from);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    await api.identify(identity);
    let result: Awaited<ReturnType<BotApiService["cancelOrder"]>>;
    try {
      result = await api.cancelOrder(identity.telegramId, orderId);
    } catch (error) {
      if (!isOrderNotFound(error)) throw error;
      await replyOrderNotFound(ctx);
      return;
    }
    await answerCallback(
      ctx,
      result.changed ? "Pedido cancelado" : "El pedido ya estaba cancelado",
    );
    await sendView(ctx, buildOrderDetailView(result.order, page));
  });
