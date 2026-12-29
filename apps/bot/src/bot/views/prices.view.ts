import type { BotView, VariantsPage } from "../../types/bot.js";
import { availabilityLabel, escapeHtml, formatCop, formatWeight } from "../../utils/format.js";
import { menuOnlyKeyboard } from "../keyboards/main.keyboard.js";
import { pricesKeyboard, pricesUnavailableKeyboard } from "../keyboards/prices.keyboard.js";

export const buildPricesView = (page: VariantsPage, requestedPage: number): BotView => {
  if (page.meta.total === 0) {
    return {
      text: ["💰 <b>Precios</b>", "", "Todavía no hay precios publicados."].join("\n"),
      keyboard: menuOnlyKeyboard(),
    };
  }

  if (requestedPage > page.meta.totalPages || page.data.length === 0) {
    return {
      text: ["💰 <b>Precios</b>", "", "La página solicitada ya no está disponible."].join("\n"),
      keyboard: pricesUnavailableKeyboard(),
    };
  }

  const lines = page.data.map((variant) => {
    const presentation = `${variant.presentation.name} (${formatWeight(
      variant.presentation.weightGrams,
    )})`;

    return [
      `<b>${escapeHtml(variant.product.name)}</b> — ${escapeHtml(variant.flavor.name)} · ${escapeHtml(presentation)}`,
      `${formatCop(variant.priceCents)} · ${availabilityLabel(variant.stock)}`,
    ].join("\n");
  });

  return {
    text: [
      "💰 <b>Precios</b>",
      `Página ${page.meta.page} de ${page.meta.totalPages}`,
      "",
      lines.join("\n\n"),
    ].join("\n"),
    keyboard: pricesKeyboard(page.meta.page, page.meta.totalPages),
  };
};
