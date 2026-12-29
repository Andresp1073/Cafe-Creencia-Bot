import type { BotView } from "../../types/bot.js";
import { escapeHtml } from "../../utils/format.js";
import { mainMenuKeyboard, menuOnlyKeyboard } from "../keyboards/main.keyboard.js";

export const buildWelcomeView = (displayName?: string, cartCount = 0): BotView => {
  const greeting = displayName ? `¡Hola, ${escapeHtml(displayName)}!` : "¡Hola!";

  return {
    text: [
      `${greeting}`,
      "",
      "Bienvenido a <b>Café Creencia</b>.",
      "",
      "Desde aquí puedes ver el catálogo, armar tu carrito y hacer tu pedido.",
      "",
      "Elige una opción para comenzar.",
    ].join("\n"),
    keyboard: mainMenuKeyboard(cartCount),
  };
};

export const buildMenuView = (cartCount = 0): BotView => ({
  text: ["<b>Menú principal</b>", "", "¿Qué deseas hacer?"].join("\n"),
  keyboard: mainMenuKeyboard(cartCount),
});

export const buildHelpView = (cartCount = 0): BotView => ({
  text: [
    "<b>Ayuda</b>",
    "",
    "Comandos disponibles:",
    "/start - Iniciar el bot",
    "/menu - Abrir el menú principal",
    "/carrito - Ver tu carrito",
    "/pedidos - Ver tus pedidos",
    "/cancelar - Cancelar el pedido en curso (no borra tu carrito)",
    "/chatid - Ver el ID de este chat",
    "/help - Mostrar esta ayuda",
    "",
    "Usa los botones para navegar. Si algo falla, tu carrito se conserva.",
  ].join("\n"),
  keyboard: mainMenuKeyboard(cartCount),
});

export const buildFallbackView = (cartCount = 0): BotView => ({
  text: ["No entendí ese mensaje.", "", "Usa /menu o elige una opción."].join("\n"),
  keyboard: menuOnlyKeyboard(cartCount),
});

export const buildUnknownCommandView = (cartCount = 0): BotView => ({
  text: [
    "No reconozco ese comando.",
    "",
    "Comandos disponibles: /start, /menu, /carrito, /pedidos, /cancelar, /chatid, /help.",
  ].join("\n"),
  keyboard: menuOnlyKeyboard(cartCount),
});

export const buildErrorView = (message: string): BotView => ({
  text: message,
  keyboard: menuOnlyKeyboard(),
});
