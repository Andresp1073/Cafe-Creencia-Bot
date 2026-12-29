import { MAX_BUTTON_TEXT_LENGTH } from "../../config/constants.js";
import type { InlineKeyboardMarkup, Presentation } from "../../types/bot.js";
import { presentationCallback, presentationsPageCallback } from "../../utils/callback-data.js";
import { truncateText } from "../../utils/format.js";
import { menuRow, navigationRow } from "./common.keyboard.js";

export const presentationsKeyboard = (
  presentations: Presentation[],
  page: number,
  totalPages: number,
): InlineKeyboardMarkup => {
  const rows = presentations.map((presentation) => [
    {
      text: truncateText(`Ver ${presentation.name}`, MAX_BUTTON_TEXT_LENGTH),
      callback_data: presentationCallback(page, presentation.id),
    },
  ]);

  const navigation = navigationRow(page, totalPages, presentationsPageCallback);
  if (navigation.length > 0) {
    rows.push(navigation);
  }

  rows.push(menuRow());
  return { inline_keyboard: rows };
};

export const presentationBackKeyboard = (page: number): InlineKeyboardMarkup => ({
  inline_keyboard: [
    [{ text: "◀ Volver a presentaciones", callback_data: presentationsPageCallback(page) }],
    menuRow(),
  ],
});
