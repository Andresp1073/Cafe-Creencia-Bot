import type { InlineKeyboardMarkup } from "../../types/bot.js";
import { CALLBACK } from "../../utils/callback-data.js";

export const mainMenuKeyboard = (cartCount = 0): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "Catálogo", callback_data: CALLBACK.CATALOG }],
    [
      {
        text: cartCount > 0 ? `Mi carrito (${cartCount})` : "Mi carrito",
        callback_data: CALLBACK.CART,
      },
      { text: "Mis pedidos", callback_data: CALLBACK.ORDERS },
    ],
    [{ text: "Ayuda", callback_data: CALLBACK.HELP }],
  ],
});

export const menuOnlyKeyboard = (cartCount = 0): InlineKeyboardMarkup =>
  mainMenuKeyboard(cartCount);
