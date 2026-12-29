import type { InlineKeyboardMarkup, PaymentMethod } from "../../types/bot.js";
import {
  CALLBACK,
  checkoutCancelCallback,
  checkoutConfirmCallback,
  checkoutConsentCallback,
  checkoutEditCallback,
  checkoutMethodCallback,
  checkoutPaymentCallback,
  ordersPageCallback,
} from "../../utils/callback-data.js";
import { menuRow } from "./common.keyboard.js";

export const checkoutPromptKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [[{ text: "Ver mis pedidos", callback_data: ordersPageCallback(1) }], menuRow()],
});

export const checkoutMethodKeyboard = (deliveryAvailable = true): InlineKeyboardMarkup => {
  const rows = [[{ text: "Recoger en tienda", callback_data: checkoutMethodCallback("PICKUP") }]];

  if (deliveryAvailable) {
    rows.push([{ text: "Entrega a domicilio", callback_data: checkoutMethodCallback("DELIVERY") }]);
  }

  rows.push([{ text: "Cancelar", callback_data: checkoutCancelCallback() }]);
  return { inline_keyboard: rows };
};

export const checkoutCancelKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "Cancelar pedido", callback_data: checkoutCancelCallback() }],
    menuRow(),
  ],
});

export const checkoutConfirmKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "Confirmar pedido", callback_data: checkoutConfirmCallback() }],
    [{ text: "Editar datos", callback_data: checkoutEditCallback() }],
    [{ text: "Cancelar", callback_data: checkoutCancelCallback() }],
  ],
});

export const checkoutConsentKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [
      {
        text: "Autorizo el tratamiento de mis datos",
        callback_data: checkoutConsentCallback(true),
      },
    ],
    [{ text: "No autorizo", callback_data: checkoutConsentCallback(false) }],
  ],
});

export const checkoutPaymentKeyboard = (methods: PaymentMethod[]): InlineKeyboardMarkup => ({
  inline_keyboard: [
    ...methods.map((method) => [
      { text: method.label, callback_data: checkoutPaymentCallback(method.code) },
    ]),
    [{ text: "Cancelar", callback_data: checkoutCancelCallback() }],
  ],
});

export const checkoutBackToCartKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "Volver al carrito", callback_data: CALLBACK.CART }],
    [{ text: "Cancelar", callback_data: checkoutCancelCallback() }],
  ],
});
