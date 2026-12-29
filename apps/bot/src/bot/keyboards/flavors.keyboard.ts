import { MAX_BUTTON_TEXT_LENGTH } from "../../config/constants.js";
import type { Flavor, InlineKeyboardMarkup } from "../../types/bot.js";
import { flavorCallback, flavorsPageCallback } from "../../utils/callback-data.js";
import { truncateText } from "../../utils/format.js";
import { menuRow, navigationRow } from "./common.keyboard.js";

export const flavorsKeyboard = (
  flavors: Flavor[],
  page: number,
  totalPages: number,
): InlineKeyboardMarkup => {
  const rows = flavors.map((flavor) => [
    {
      text: truncateText(`Ver ${flavor.name}`, MAX_BUTTON_TEXT_LENGTH),
      callback_data: flavorCallback(page, flavor.id),
    },
  ]);

  const navigation = navigationRow(page, totalPages, flavorsPageCallback);
  if (navigation.length > 0) {
    rows.push(navigation);
  }

  rows.push(menuRow());
  return { inline_keyboard: rows };
};

export const flavorBackKeyboard = (page: number): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "◀ Volver a sabores", callback_data: flavorsPageCallback(page) }],
    menuRow(),
  ],
});
