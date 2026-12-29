import type { Cart, Order, OrderPreview } from "../../services/api/schemas.js";
import type { BotView, PaymentMethod } from "../../types/bot.js";
import { escapeHtml, formatCop } from "../../utils/format.js";
import {
  checkoutBackToCartKeyboard,
  checkoutConfirmKeyboard,
  checkoutConsentKeyboard,
  checkoutMethodKeyboard,
  checkoutPaymentKeyboard,
  checkoutPromptKeyboard,
} from "../keyboards/checkout.keyboard.js";

export interface CheckoutSummary {
  deliveryMethod: "PICKUP" | "DELIVERY";
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  deliveryCity?: string;
  paymentMethodLabel?: string;
}

const methodLabel = (method: "PICKUP" | "DELIVERY"): string =>
  method === "DELIVERY" ? "Entrega a domicilio" : "Recoger en tienda";

export const buildCheckoutPromptView = (message: string): BotView => ({
  text: ["<b>Finalizar pedido</b>", "", message].join("\n"),
  keyboard: checkoutPromptKeyboard(),
});

export const buildCheckoutMethodView = (deliveryAvailable = true): BotView => ({
  text: [
    "<b>Finalizar pedido</b>",
    "",
    deliveryAvailable
      ? "¿Cómo deseas recibir tu pedido?"
      : "Por ahora solo está disponible recoger en tienda.",
  ].join("\n"),
  keyboard: checkoutMethodKeyboard(deliveryAvailable),
});

export const buildCheckoutConsentView = (): BotView => ({
  text: [
    "<b>Autorización de datos</b>",
    "",
    "Para procesar tu pedido necesitamos guardar tu nombre, teléfono y, si aplica, tu dirección de entrega.",
    "Usaremos estos datos únicamente para gestionar tu pedido y avisarte por este chat.",
    "Puedes solicitar la actualización o eliminación de tus datos contactando al equipo de Café Creencia.",
    "",
    "¿Autorizas el tratamiento de tus datos personales?",
  ].join("\n"),
  keyboard: checkoutConsentKeyboard(),
});

export const buildCheckoutPaymentView = (methods: PaymentMethod[]): BotView => ({
  text: ["<b>Método de pago</b>", "", "¿Cómo deseas pagar tu pedido?"].join("\n"),
  keyboard: checkoutPaymentKeyboard(methods),
});

export const buildCheckoutUnavailableView = (unavailable: OrderPreview["unavailable"]): BotView => {
  const lines = ["<b>Productos no disponibles</b>", "", "Ajusta tu carrito antes de continuar:"];

  for (const item of unavailable) {
    lines.push(
      `- ${escapeHtml(item.productName)} ${escapeHtml(item.flavorName)} ${escapeHtml(
        item.presentationName,
      )} (pediste ${item.quantity})`,
    );
  }

  return {
    text: lines.join("\n"),
    keyboard: checkoutBackToCartKeyboard(),
  };
};

export const buildCheckoutSummaryView = (
  cart: Cart | OrderPreview,
  summary: CheckoutSummary,
): BotView => {
  const lines = ["<b>Confirma tu pedido</b>", ""];

  for (const [index, item] of cart.items.entries()) {
    lines.push(
      `${index + 1}. ${escapeHtml(item.productName)} - ${escapeHtml(item.flavorName)} ${escapeHtml(
        item.presentationName,
      )} x${item.quantity} (${formatCop(item.lineTotalCents)})`,
    );
  }

  lines.push("");
  lines.push(`Entrega: <b>${methodLabel(summary.deliveryMethod)}</b>`);
  lines.push(`Nombre: ${escapeHtml(summary.customerName)}`);
  lines.push(`Teléfono: ${escapeHtml(summary.customerPhone)}`);

  if (summary.deliveryMethod === "DELIVERY") {
    lines.push(`Dirección: ${escapeHtml(summary.deliveryAddress ?? "")}`);
    lines.push(`Ciudad: ${escapeHtml(summary.deliveryCity ?? "")}`);
  }

  if (summary.paymentMethodLabel) {
    lines.push(`Pago: <b>${escapeHtml(summary.paymentMethodLabel)}</b>`);
  }

  lines.push("");
  lines.push(`Subtotal: ${formatCop(cart.subtotalCents)}`);
  lines.push(`Envío: ${formatCop(cart.deliveryFeeCents)}`);
  lines.push(`<b>Total: ${formatCop(cart.totalCents)}</b>`);

  return {
    text: lines.join("\n"),
    keyboard: checkoutConfirmKeyboard(),
  };
};

export const buildOrderCreatedView = (order: Order): BotView => ({
  text: [
    "<b>Pedido recibido</b>",
    "",
    `Número: <b>#${order.dailyNumber ?? "?"}</b>`,
    `Referencia interna: ${escapeHtml(order.orderNumber)}`,
    `Total: <b>${formatCop(order.totalCents)}</b>`,
    "",
    "Te avisaremos por este chat cuando el estado de tu pedido cambie.",
  ].join("\n"),
  keyboard: checkoutPromptKeyboard(),
});
