import type { Telegraf } from "telegraf";

import {
  buildCustomerOrderNotification,
  buildOrderNotification,
  buildOrderNotificationKeyboard,
  type NotificationOrder,
} from "../../bot/views/notification.view.js";
import { notificationPayloadSchema, type NotificationPayload, type Order } from "../api/schemas.js";
import type { BotApiService } from "../../types/bot.js";
import { summarizeError } from "../../utils/errors.js";
import type { Logger } from "../../utils/logger.js";

export interface NotificationWorkerOptions {
  bot: Telegraf;
  api: BotApiService;
  logger: Logger;
  adminChatIds: string[];
  intervalMs?: number;
}

const errorText = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message.slice(0, 1000);
  }

  return "Error desconocido al enviar la notificacion";
};

const notificationOrderFromPayload = (payload: NotificationPayload): NotificationOrder => ({
  id: payload.orderId,
  orderNumber: payload.orderNumber,
  dailyNumber: payload.dailyNumber,
  status: payload.status,
  customerName: payload.customerName,
  customerPhone: payload.customerPhone,
  telegramUsername: payload.telegramUsername,
  deliveryMethod: payload.deliveryMethod,
  deliveryAddress: payload.deliveryAddress,
  deliveryCity: payload.deliveryCity,
  deliveryNotes: payload.deliveryNotes,
  subtotalCents: payload.subtotalCents,
  deliveryFeeCents: payload.deliveryFeeCents,
  totalCents: payload.totalCents,
  items: payload.items.map((item) => ({
    ...item,
    variantName: `${item.flavorName} ${item.presentationName}`.trim(),
  })),
});

const notificationOrderFromOrder = (order: Order): NotificationOrder => ({
  id: order.id,
  orderNumber: order.orderNumber,
  dailyNumber: order.dailyNumber,
  status: order.status,
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  telegramUsername: order.customer?.telegramUsername ?? null,
  deliveryMethod: order.deliveryMethod,
  deliveryAddress: order.deliveryAddress,
  deliveryCity: order.deliveryCity,
  deliveryNotes: order.deliveryNotes,
  subtotalCents: order.subtotalCents,
  deliveryFeeCents: order.deliveryFeeCents,
  totalCents: order.totalCents,
  items: order.items.map((item) => ({
    quantity: item.quantity,
    productName: item.productName,
    variantName: item.variantName,
    lineTotalCents: item.lineTotalCents,
  })),
});

export const startNotificationWorker = ({
  bot,
  api,
  logger,
  adminChatIds,
  intervalMs = 15_000,
}: NotificationWorkerOptions): (() => void) => {
  let stopped = false;
  let running = false;
  let timer: NodeJS.Timeout | undefined;

  const schedule = () => {
    if (!stopped) {
      timer = setTimeout(tick, intervalMs);
    }
  };

  const tick = async (): Promise<void> => {
    if (running || stopped) {
      return;
    }

    running = true;

    try {
      while (!stopped) {
        const notification = await api.claimNotification();

        if (!notification) {
          break;
        }

        const payload = notificationPayloadSchema.safeParse(notification.payload);
        const order = payload.success
          ? notificationOrderFromPayload(payload.data)
          : notification.order
            ? notificationOrderFromOrder(notification.order)
            : null;

        if (!order) {
          await api.completeNotification(
            notification.id,
            "FAILED",
            "La notificacion no tiene un pedido valido",
          );
          continue;
        }

        try {
          let telegramMessageId: string | undefined;

          if (notification.recipientTelegramId) {
            const view = buildCustomerOrderNotification(order);
            const message = await bot.telegram.sendMessage(
              notification.recipientTelegramId,
              view.text,
              {
                parse_mode: "HTML",
                reply_markup: view.keyboard,
              },
            );
            telegramMessageId = String(message.message_id);
          } else {
            if (adminChatIds.length === 0) {
              throw new Error("TELEGRAM_ADMIN_CHAT_ID no configurado");
            }

            const keyboard = buildOrderNotificationKeyboard(order);
            const text = buildOrderNotification(order);

            for (const adminChatId of adminChatIds) {
              const message = await bot.telegram.sendMessage(adminChatId, text, {
                parse_mode: "HTML",
                ...(keyboard ? { reply_markup: keyboard } : {}),
              });
              telegramMessageId ??= String(message.message_id);
            }
          }

          await api.completeNotification(notification.id, "SENT", undefined, telegramMessageId);
        } catch (error) {
          logger.error("No se pudo enviar la notificacion", {
            notificationId: notification.id,
            error: summarizeError(error),
          });
          await api.completeNotification(notification.id, "FAILED", errorText(error));
        }
      }
    } catch (error) {
      logger.error("Error en el worker de notificaciones", {
        error: summarizeError(error),
      });
    } finally {
      running = false;
      schedule();
    }
  };

  void tick();

  return () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
    }
  };
};
