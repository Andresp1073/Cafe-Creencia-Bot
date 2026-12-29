import type { InlineKeyboardButton } from "../../types/bot.js";
import { CALLBACK } from "../../utils/callback-data.js";

export const mainMenuButton = (): InlineKeyboardButton => ({
  text: "🏠 Menú principal",
  callback_data: CALLBACK.MENU,
});

export const menuRow = (): InlineKeyboardButton[] => [mainMenuButton()];

export const navigationRow = (
  page: number,
  totalPages: number,
  buildCallback: (page: number) => string,
): InlineKeyboardButton[] => {
  const row: InlineKeyboardButton[] = [];

  if (page > 1) {
    row.push({ text: "◀ Anterior", callback_data: buildCallback(page - 1) });
  }

  if (page < totalPages) {
    row.push({ text: "Siguiente ▶", callback_data: buildCallback(page + 1) });
  }

  return row;
};
