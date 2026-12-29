import type { InlineKeyboardMarkup } from "../../types/bot.js";
import { pricesPageCallback } from "../../utils/callback-data.js";
import { menuRow, navigationRow } from "./common.keyboard.js";

export const pricesKeyboard = (page: number, totalPages: number): InlineKeyboardMarkup => {
  const rows = [];
  const navigation = navigationRow(page, totalPages, pricesPageCallback);

  if (navigation.length > 0) {
    rows.push(navigation);
  }

  rows.push(menuRow());
  return { inline_keyboard: rows };
};

export const pricesUnavailableKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [[{ text: "Ver precios", callback_data: pricesPageCallback(1) }], menuRow()],
});
