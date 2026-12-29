import type { BotView, Cart } from "../../types/bot.js";
import { escapeHtml, formatCop } from "../../utils/format.js";
import {
  cartAddedKeyboard,
  cartClearConfirmKeyboard,
  cartEmptyKeyboard,
  cartKeyboard,
} from "../keyboards/cart.keyboard.js";

export const buildCartView = (cart: Cart): BotView => {
  if (cart.items.length === 0) {
    return {
      text: ["<b>Tu carrito está vacío</b>", "", "Agrega productos desde el catálogo."].join("\n"),
      keyboard: cartEmptyKeyboard(),
    };
  }

  const lines = ["<b>Tu carrito</b>", ""];

  for (const [index, item] of cart.items.entries()) {
    lines.push(`<b>${index + 1}. ${escapeHtml(item.productName)}</b>`);
    lines.push(`${escapeHtml(item.flavorName)} - ${escapeHtml(item.presentationName)}`);
    lines.push(
      `${item.quantity} x ${formatCop(item.unitPriceCents)} = <b>${formatCop(
        item.lineTotalCents,
      )}</b>`,
    );
    lines.push("");
  }

  lines.push(`Subtotal: <b>${formatCop(cart.subtotalCents)}</b>`);
  lines.push("Recogida en tienda: sin costo de envío.");
  lines.push(
    cart.deliveryFeeConfigured
      ? "También puedes elegir entrega a domicilio al finalizar."
      : "Por ahora solo está disponible recoger en tienda.",
  );

  return {
    text: lines.join("\n"),
    keyboard: cartKeyboard(cart),
  };
};

export const buildCartAddedView = (cart: Cart, productName?: string): BotView => ({
  text: [
    "<b>Agregado al carrito</b>",
    "",
    productName ? escapeHtml(productName) : "Producto agregado.",
    `Productos: ${cart.itemCount}`,
    `Subtotal: <b>${formatCop(cart.subtotalCents)}</b>`,
  ].join("\n"),
  keyboard: cartAddedKeyboard(),
});

export const buildCartClearView = (cart: Cart): BotView => ({
  text: [
    "<b>Vaciar carrito</b>",
    "",
    `Se eliminarán ${cart.itemCount} producto(s) del carrito.`,
    "Esta acción no se puede deshacer.",
  ].join("\n"),
  keyboard: cartClearConfirmKeyboard(),
});
