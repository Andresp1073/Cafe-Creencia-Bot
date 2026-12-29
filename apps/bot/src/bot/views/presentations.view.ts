import { PRESENTATIONS_PAGE_SIZE } from "../../config/constants.js";
import type { BotView, Presentation, VariantsPage } from "../../types/bot.js";
import { availabilityLabel, escapeHtml, formatCop, formatWeight } from "../../utils/format.js";
import { menuOnlyKeyboard } from "../keyboards/main.keyboard.js";
import {
  presentationBackKeyboard,
  presentationsKeyboard,
} from "../keyboards/presentations.keyboard.js";

export const buildPresentationsView = (
  presentations: Presentation[],
  requestedPage: number,
): BotView => {
  if (presentations.length === 0) {
    return {
      text: ["📦 <b>Presentaciones</b>", "", "Todavía no hay presentaciones publicadas."].join(
        "\n",
      ),
      keyboard: menuOnlyKeyboard(),
    };
  }

  const totalPages = Math.max(1, Math.ceil(presentations.length / PRESENTATIONS_PAGE_SIZE));
  const page = Math.min(Math.max(requestedPage, 1), totalPages);
  const visiblePresentations = presentations.slice(
    (page - 1) * PRESENTATIONS_PAGE_SIZE,
    page * PRESENTATIONS_PAGE_SIZE,
  );

  return {
    text: [
      "📦 <b>Presentaciones</b>",
      `Página ${page} de ${totalPages}`,
      "",
      "Selecciona una presentación para ver las variantes disponibles.",
    ].join("\n"),
    keyboard: presentationsKeyboard(visiblePresentations, page, totalPages),
  };
};

export const buildPresentationDetailView = (
  presentation: Presentation,
  variantsPage: VariantsPage,
  listPage: number,
): BotView => {
  const lines = [
    `📦 <b>${escapeHtml(presentation.name)}</b>`,
    `Peso: ${formatWeight(presentation.weightGrams)}`,
    "",
  ];

  if (variantsPage.data.length === 0) {
    lines.push("No hay variantes disponibles para esta presentación.");
  } else {
    lines.push("<b>Variantes disponibles</b>");

    for (const variant of variantsPage.data) {
      lines.push(
        `• ${escapeHtml(variant.product.name)} · ${escapeHtml(variant.flavor.name)}: <b>${formatCop(
          variant.priceCents,
        )}</b> — ${availabilityLabel(variant.stock)}`,
      );
    }

    if (variantsPage.meta.total > variantsPage.data.length) {
      lines.push(
        "",
        `Mostrando ${variantsPage.data.length} de ${variantsPage.meta.total} variantes.`,
      );
    }
  }

  return {
    text: lines.join("\n"),
    keyboard: presentationBackKeyboard(listPage),
  };
};

export const buildPresentationUnavailableView = (listPage: number): BotView => ({
  text: "Esta presentación ya no está disponible.",
  keyboard: presentationBackKeyboard(listPage),
});
