import type { BotView, Order } from "../../types/bot.js";
import { escapeHtml, orderReference } from "../../utils/format.js";
import { mainMenuKeyboard } from "../keyboards/main.keyboard.js";

export const buildOrderReadyView = (order: Order): BotView => {
  const reference = orderReference(order.dailyNumber, order.orderNumber);
  const lines = [
    "<b>Tu pedido esta listo</b>",
    "",
    `Pedido: <b>${escapeHtml(reference)}</b>`,
    "",
    order.deliveryMethod === "PICKUP"
      ? "Ya puedes pasar a recogerlo por la tienda."
      : `Muy pronto lo enviaremos a ${escapeHtml(
          order.deliveryAddress ?? "",
        )}, ${escapeHtml(order.deliveryCity ?? "")}.`,
    "",
    "Gracias por tu compra.",
  ];

  return {
    text: lines.join("\n"),
    keyboard: mainMenuKeyboard(),
  };
};
