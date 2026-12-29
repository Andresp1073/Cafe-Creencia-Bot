import type { BotView, ProductsPage } from "../../types/bot.js";
import { catalogKeyboard, catalogUnavailableKeyboard } from "../keyboards/catalog.keyboard.js";
import { menuOnlyKeyboard } from "../keyboards/main.keyboard.js";

export const buildCatalogView = (page: ProductsPage, requestedPage: number): BotView => {
  if (page.meta.total === 0) {
    return {
      text: [
        "☕ <b>Nuestro catálogo</b>",
        "",
        "El catálogo se está preparando. Vuelve a consultarlo más tarde.",
      ].join("\n"),
      keyboard: menuOnlyKeyboard(),
    };
  }

  if (requestedPage > page.meta.totalPages || page.data.length === 0) {
    return {
      text: ["☕ <b>Nuestro catálogo</b>", "", "La página solicitada ya no está disponible."].join(
        "\n",
      ),
      keyboard: catalogUnavailableKeyboard(),
    };
  }

  return {
    text: "☕ <b>Nuestro catálogo</b>",
    keyboard: catalogKeyboard(page.data, page.meta.page, page.meta.totalPages),
  };
};
