import type { BotView, Order } from "../../types/bot.js";
import { escapeHtml, formatCop, orderReference } from "../../utils/format.js";
import { mainMenuKeyboard } from "../keyboards/main.keyboard.js";
import {
  orderCancelConfirmKeyboard,
  orderDetailKeyboard,
  ordersKeyboard,
} from "../keyboards/orders.keyboard.js";

const STATUS_LABELS: Record<Order["status"], string> = {
  PENDING: "Recibido",
  CONFIRMED: "Aceptado",
  PROCESSING: "En preparación",
  READY: "Listo para recoger",
  OUT_FOR_DELIVERY: "En camino",
  DELIVERED: "Entregado",
  REJECTED: "Rechazado",
  CANCELLED: "Cancelado",
};

export const statusLabel = (status: Order["status"]): string => STATUS_LABELS[status];

const formatDate = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("es-CO");
};

export const buildOrdersView = (orders: Order[], page: number, totalPages: number): BotView => {
  if (orders.length === 0) {
    return {
      text: ["<b>Mis pedidos</b>", "", "Todavía no tienes pedidos registrados."].join("\n"),
      keyboard: mainMenuKeyboard(),
    };
  }

  const lines = ["<b>Mis pedidos</b>", ""];

  for (const order of orders) {
    lines.push(`<b>${escapeHtml(orderReference(order.dailyNumber, order.orderNumber))}</b>`);
    lines.push(`${statusLabel(order.status)} - ${formatCop(order.totalCents)}`);
    lines.push(formatDate(order.createdAt));
    lines.push("");
  }

  return {
    text: lines.join("\n"),
    keyboard: ordersKeyboard(orders, page, totalPages),
  };
};

export const buildOrderDetailView = (order: Order, page: number): BotView => {
  const lines = [
    `<b>Pedido ${escapeHtml(orderReference(order.dailyNumber, order.orderNumber))}</b>`,
    "",
    `Estado: <b>${statusLabel(order.status)}</b>`,
    `Fecha: ${formatDate(order.createdAt)}`,
    order.deliveryMethod === "PICKUP"
      ? "Entrega: recoger en tienda"
      : `Entrega: ${escapeHtml(order.deliveryAddress ?? "")}, ${escapeHtml(
          order.deliveryCity ?? "",
        )}`,
    "",
    "<b>Productos</b>",
  ];

  for (const item of order.items) {
    lines.push(
      `${item.quantity} x ${escapeHtml(item.productName)} ${escapeHtml(
        item.variantName,
      )}: ${formatCop(item.lineTotalCents)}`,
    );
  }

  lines.push("");
  lines.push(`Subtotal: ${formatCop(order.subtotalCents)}`);
  lines.push(`Envío: ${formatCop(order.deliveryFeeCents)}`);
  lines.push(`Total: <b>${formatCop(order.totalCents)}</b>`);

  return {
    text: lines.join("\n"),
    keyboard: orderDetailKeyboard(order, page),
  };
};

export const buildOrderNotFoundView = (): BotView => ({
  text: "Pedido no encontrado",
  keyboard: mainMenuKeyboard(),
});

export const buildOrderCancelConfirmView = (order: Order, page: number): BotView => ({
  text: [
    `<b>¿Cancelar el pedido ${escapeHtml(orderReference(order.dailyNumber, order.orderNumber))}?</b>`,
    "",
    "Esta accion no se puede deshacer.",
  ].join("\n"),
  keyboard: orderCancelConfirmKeyboard(page, order.id),
});
