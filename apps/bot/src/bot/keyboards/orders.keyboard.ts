import type { InlineKeyboardMarkup, Order } from "../../types/bot.js";
import {
  orderCancelCallback,
  orderCancelConfirmCallback,
  orderDetailCallback,
  ordersPageCallback,
} from "../../utils/callback-data.js";
import { orderReference } from "../../utils/format.js";
import { menuRow, navigationRow } from "./common.keyboard.js";

export const ordersKeyboard = (
  orders: Order[],
  page: number,
  totalPages: number,
): InlineKeyboardMarkup => {
  const rows = orders.map((order) => [
    {
      text: `${orderReference(order.dailyNumber, order.orderNumber)} - ${order.status}`,
      callback_data: orderDetailCallback(page, order.id),
    },
  ]);

  const navigation = navigationRow(page, totalPages, ordersPageCallback);
  if (navigation.length > 0) {
    rows.push(navigation);
  }

  rows.push(menuRow());
  return { inline_keyboard: rows };
};

export const orderDetailKeyboard = (order: Order, page: number): InlineKeyboardMarkup => {
  const rows: InlineKeyboardMarkup["inline_keyboard"] = [];

  if (order.status === "PENDING") {
    rows.push([{ text: "Cancelar pedido", callback_data: orderCancelCallback(page, order.id) }]);
  }

  rows.push([{ text: "Volver a mis pedidos", callback_data: ordersPageCallback(page) }], menuRow());

  return { inline_keyboard: rows };
};

export const orderCancelConfirmKeyboard = (
  page: number,
  orderId: string,
): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [
      {
        text: "Si, cancelar pedido",
        callback_data: orderCancelConfirmCallback(page, orderId),
      },
    ],
    [{ text: "No, volver", callback_data: orderDetailCallback(page, orderId) }],
    menuRow(),
  ],
});
