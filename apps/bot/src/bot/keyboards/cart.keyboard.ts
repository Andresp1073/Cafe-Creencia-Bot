import type { Cart, InlineKeyboardMarkup } from "../../types/bot.js";
import {
  CALLBACK,
  cartClearCallback,
  cartClearConfirmCallback,
  cartDecreaseCallback,
  cartIncreaseCallback,
  cartRemoveCallback,
  catalogPageCallback,
  checkoutStartCallback,
} from "../../utils/callback-data.js";
import { menuRow } from "./common.keyboard.js";

export const cartKeyboard = (cart: Cart): InlineKeyboardMarkup => {
  const itemRows = cart.items.map((item) => [
    { text: "-", callback_data: cartDecreaseCallback(item.variantId) },
    { text: "+", callback_data: cartIncreaseCallback(item.variantId) },
    { text: "Quitar", callback_data: cartRemoveCallback(item.variantId) },
  ]);

  return {
    inline_keyboard: [
      ...itemRows,
      [{ text: "Vaciar carrito", callback_data: cartClearCallback() }],
      [{ text: "Finalizar pedido", callback_data: checkoutStartCallback() }],
      menuRow(),
    ],
  };
};

export const cartClearConfirmKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "Sí, vaciar", callback_data: cartClearConfirmCallback() }],
    [{ text: "No, volver", callback_data: CALLBACK.CART }],
    menuRow(),
  ],
});

export const cartAddedKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "Seguir viendo", callback_data: catalogPageCallback(1) }],
    [{ text: "Ir al carrito", callback_data: CALLBACK.CART }],
    menuRow(),
  ],
});

export const cartEmptyKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [[{ text: "Ver catalogo", callback_data: catalogPageCallback(1) }], menuRow()],
});
