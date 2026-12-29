import type { BotView, InlineKeyboardMarkup } from "../../types/bot.js";
import { adminStatusCallback } from "../../utils/callback-data.js";
import { escapeHtml, formatCop, orderReference } from "../../utils/format.js";
import { mainMenuKeyboard } from "../keyboards/main.keyboard.js";

export type NotificationOrder = {
  id: string;
  orderNumber: string;
  dailyNumber?: number | null;
  status: string;
  customerName: string;
  customerPhone: string;
  telegramUsername?: string | null;
  deliveryMethod: "PICKUP" | "DELIVERY";
  deliveryAddress?: string | null;
  deliveryCity?: string | null;
  deliveryNotes?: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  items: Array<{
    quantity: number;
    productName: string;
    variantName?: string;
    flavorName?: string;
    presentationName?: string;
    lineTotalCents: number;
  }>;
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Recibido",
  CONFIRMED: "Aceptado",
  PROCESSING: "En preparación",
  READY: "Listo para recoger",
  OUT_FOR_DELIVERY: "En camino",
  DELIVERED: "Entregado",
  REJECTED: "Rechazado",
  CANCELLED: "Cancelado",
};

const statusLabel = (status: string): string => STATUS_LABELS[status] ?? status;

const customerStatusDetail = (
  status: string,
  deliveryMethod: NotificationOrder["deliveryMethod"],
): string => {
  switch (status) {
    case "CONFIRMED":
      return deliveryMethod === "PICKUP"
        ? "Tu pedido ya está confirmado. Espera el aviso para recogerlo."
        : "El equipo confirmó tu pedido.";
    case "READY":
      return "Tu pedido está listo para recoger.";
    case "OUT_FOR_DELIVERY":
      return "Tu pedido va en camino.";
    case "DELIVERED":
      return "Tu pedido fue entregado. Gracias por tu compra.";
    case "REJECTED":
      return "El equipo rechazó tu pedido. Si tienes dudas, escríbenos.";
    case "CANCELLED":
      return "Tu pedido fue cancelado.";
    case "PENDING":
      return "Recibimos tu pedido.";
    default:
      return "";
  }
};

export const buildOrderNotification = (order: NotificationOrder): string => {
  const reference = orderReference(order.dailyNumber, order.orderNumber);
  const title = order.status === "PENDING" ? "Nuevo pedido" : "Pedido actualizado";
  const telegramContact = order.telegramUsername
    ? `@${escapeHtml(order.telegramUsername)}`
    : escapeHtml(order.customerPhone || "no disponible");
  const lines = [
    `<b>${title}</b>`,
    "",
    `<b>Pedido ${escapeHtml(reference)}</b>`,
    ...(order.dailyNumber ? [`Referencia: ${escapeHtml(order.orderNumber)}`] : []),
    `Estado: ${escapeHtml(statusLabel(order.status))}`,
    `Cliente: ${escapeHtml(order.customerName)}`,
    `Tel\u00e9fono: ${escapeHtml(order.customerPhone)}`,
    `Telegram: ${telegramContact}`,
    order.deliveryMethod === "PICKUP"
      ? "Entrega: recoger en tienda"
      : `Entrega: ${escapeHtml(order.deliveryAddress ?? "")}, ${escapeHtml(
          order.deliveryCity ?? "",
        )}`,
  ];

  if (order.deliveryNotes) {
    lines.push(`Notas: ${escapeHtml(order.deliveryNotes)}`);
  }

  lines.push("", "<b>Productos</b>");

  for (const item of order.items) {
    const variant =
      item.variantName ?? [item.flavorName, item.presentationName].filter(Boolean).join(" ");
    lines.push(
      `${item.quantity} x ${escapeHtml(item.productName)} ${escapeHtml(variant)}: ${formatCop(item.lineTotalCents)}`,
    );
  }

  lines.push("");
  lines.push(`Subtotal: ${formatCop(order.subtotalCents)}`);
  lines.push(`Envío: ${formatCop(order.deliveryFeeCents)}`);
  lines.push(`Total: <b>${formatCop(order.totalCents)}</b>`);

  return lines.join("\n");
};

export const buildCustomerOrderNotification = (order: NotificationOrder): BotView => {
  const reference = orderReference(order.dailyNumber, order.orderNumber);
  const detail = customerStatusDetail(order.status, order.deliveryMethod);
  const lines = [
    `<b>Pedido ${escapeHtml(reference)}</b>`,
    "",
    `Estado: <b>${escapeHtml(statusLabel(order.status))}</b>`,
  ];

  if (detail) {
    lines.push("", detail);
  }

  return {
    text: lines.join("\n"),
    keyboard: mainMenuKeyboard(),
  };
};

export const buildOrderNotificationKeyboard = (
  order: NotificationOrder,
): InlineKeyboardMarkup | undefined => {
  let row: InlineKeyboardMarkup["inline_keyboard"][number] | undefined;

  if (order.status === "PENDING") {
    row = [
      { text: "Aceptar pedido", callback_data: adminStatusCallback(order.id, "confirm") },
      { text: "Rechazar", callback_data: adminStatusCallback(order.id, "reject") },
    ];
  } else if (order.status === "CONFIRMED") {
    row =
      order.deliveryMethod === "PICKUP"
        ? [{ text: "Pedido listo", callback_data: adminStatusCallback(order.id, "ready") }]
        : [
            {
              text: "Pedido en camino",
              callback_data: adminStatusCallback(order.id, "outForDelivery"),
            },
          ];
  } else if (order.status === "READY" || order.status === "OUT_FOR_DELIVERY") {
    row = [{ text: "Marcar entregado", callback_data: adminStatusCallback(order.id, "delivered") }];
  }

  return row ? { inline_keyboard: [row] } : undefined;
};
