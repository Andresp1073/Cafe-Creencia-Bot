import type { AdminOrderStatus, BotApiService, HandlerDependencies } from "../../types/bot.js";
import { adminStatusActionFromCode, type AdminStatusAction } from "../../utils/callback-data.js";
import { summarizeError } from "../../utils/errors.js";
import { orderReference } from "../../utils/format.js";
import { answerCallback } from "../../utils/telegram.js";
import { isAdminCallbackAuthorized } from "../admin-auth.js";
import {
  buildOrderNotification,
  buildOrderNotificationKeyboard,
} from "../views/notification.view.js";
import { statusLabel } from "../views/orders.view.js";
import { buildOrderReadyView } from "../views/ready.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

const requireApi = (dependencies: HandlerDependencies): BotApiService => {
  if (!dependencies.api) {
    throw new Error("El servicio interno del bot no esta configurado");
  }

  return dependencies.api;
};

const STATUS_BY_ACTION: Record<AdminStatusAction, AdminOrderStatus> = {
  confirm: "CONFIRMED",
  ready: "READY",
  outForDelivery: "OUT_FOR_DELIVERY",
  delivered: "DELIVERED",
  reject: "REJECTED",
  cancel: "CANCELLED",
};

export const handleAdminOrderStatus = (
  dependencies: HandlerDependencies,
  adminChatIds: string[] = [],
  adminUserIds: string[] = [],
) =>
  withErrorHandling(dependencies, async (ctx) => {
    if (!isAdminCallbackAuthorized(ctx, adminChatIds, adminUserIds)) {
      await answerCallback(ctx, "No autorizado");
      return;
    }

    const orderId = readMatch(ctx, 1);
    const action = readMatch(ctx, 2) ? adminStatusActionFromCode(readMatch(ctx, 2) ?? "") : null;

    if (!orderId || !action) {
      await answerCallback(ctx, "Opcion no disponible");
      return;
    }

    const api = requireApi(dependencies);
    const status = STATUS_BY_ACTION[action];
    const actorName = ctx.from
      ? ctx.from.username
        ? `@${ctx.from.username}`
        : [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(" ")
      : undefined;
    const { order, changed } = await api.updateOrderStatus(orderId, status, {
      actorTelegramId: ctx.from ? String(ctx.from.id) : undefined,
      actorName,
    });

    await answerCallback(
      ctx,
      changed
        ? `Pedido actualizado: ${statusLabel(order.status)}`
        : `El pedido ya estaba en estado ${statusLabel(order.status)}`,
    );

    const text = buildOrderNotification(order);
    const keyboard = buildOrderNotificationKeyboard(order);
    const markup = keyboard ?? { inline_keyboard: [] };

    try {
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup: markup,
      });
    } catch (error) {
      dependencies.logger.warn("No se pudo editar el mensaje de administracion", {
        orderId: order.id,
        error: summarizeError(error),
      });
      await ctx.reply(text, {
        parse_mode: "HTML",
        ...(keyboard ? { reply_markup: keyboard } : {}),
      });
    }
  });

export const handleAdminOrderReady = (
  dependencies: HandlerDependencies,
  adminChatIds: string[] = [],
  adminUserIds: string[] = [],
) =>
  withErrorHandling(dependencies, async (ctx) => {
    if (!isAdminCallbackAuthorized(ctx, adminChatIds, adminUserIds)) {
      await answerCallback(ctx, "No autorizado");
      return;
    }

    const orderId = readMatch(ctx, 1);

    if (!orderId) {
      await answerCallback(ctx, "Opcion no disponible");
      return;
    }

    const api = requireApi(dependencies);
    const { order, alreadyReady } = await api.markOrderReady(orderId, { notifyCustomer: false });
    const telegramId = order.customer?.telegramId;

    if (!telegramId) {
      await answerCallback(ctx, "El cliente no tiene Telegram asociado");
      await ctx.reply(
        `Pedido ${orderReference(order.dailyNumber, order.orderNumber)} marcado como listo, pero no se pudo notificar al cliente.`,
      );
      return;
    }

    const reference = orderReference(order.dailyNumber, order.orderNumber);
    const view = buildOrderReadyView(order);

    try {
      await ctx.telegram.sendMessage(telegramId, view.text, {
        parse_mode: "HTML",
        reply_markup: view.keyboard,
      });
    } catch (error) {
      dependencies.logger.error("No se pudo avisar al cliente que el pedido esta listo", {
        orderId: order.id,
        error: summarizeError(error),
      });
      await answerCallback(ctx, "No se pudo avisar al cliente");
      await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => undefined);
      await ctx.reply(
        `Pedido ${reference} marcado como listo, pero no se pudo enviar el aviso por Telegram al cliente.`,
      );
      return;
    }

    await answerCallback(
      ctx,
      alreadyReady ? "El pedido ya estaba listo; aviso reenviado" : "Pedido listo",
    );

    await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => undefined);

    await ctx.reply(
      alreadyReady
        ? `El pedido ${reference} ya estaba listo. Se reenvio el aviso al cliente.`
        : `Pedido ${reference} listo. Se notifico al cliente.`,
    );
  });
