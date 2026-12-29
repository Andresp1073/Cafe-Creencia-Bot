import { FLAVORS_PAGE_SIZE } from "../../config/constants.js";
import type { BotView, Flavor } from "../../types/bot.js";
import { escapeHtml } from "../../utils/format.js";
import { flavorBackKeyboard, flavorsKeyboard } from "../keyboards/flavors.keyboard.js";
import { menuOnlyKeyboard } from "../keyboards/main.keyboard.js";

export const buildFlavorsView = (flavors: Flavor[], requestedPage: number): BotView => {
  if (flavors.length === 0) {
    return {
      text: ["🌱 <b>Nuestros sabores</b>", "", "Todavía no hay sabores publicados."].join("\n"),
      keyboard: menuOnlyKeyboard(),
    };
  }

  const totalPages = Math.max(1, Math.ceil(flavors.length / FLAVORS_PAGE_SIZE));
  const page = Math.min(Math.max(requestedPage, 1), totalPages);
  const visibleFlavors = flavors.slice((page - 1) * FLAVORS_PAGE_SIZE, page * FLAVORS_PAGE_SIZE);

  return {
    text: [
      "🌱 <b>Nuestros sabores</b>",
      `Página ${page} de ${totalPages}`,
      "",
      "Selecciona un sabor para conocer su información.",
    ].join("\n"),
    keyboard: flavorsKeyboard(visibleFlavors, page, totalPages),
  };
};

export const buildFlavorDetailView = (flavor: Flavor, page: number): BotView => {
  const description = flavor.description?.trim();

  return {
    text: [
      `🌱 <b>${escapeHtml(flavor.name)}</b>`,
      "",
      description ? escapeHtml(description) : "Sin descripción disponible.",
    ].join("\n"),
    keyboard: flavorBackKeyboard(page),
  };
};

export const buildFlavorUnavailableView = (page: number): BotView => ({
  text: "Este sabor ya no está disponible.",
  keyboard: flavorBackKeyboard(page),
});
