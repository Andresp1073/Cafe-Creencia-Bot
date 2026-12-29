import type { Telegraf } from "telegraf";

export const BOT_COMMANDS = [
  { command: "start", description: "Iniciar el bot" },
  { command: "menu", description: "Ver el menú principal" },
  { command: "help", description: "Ver la ayuda y los comandos" },
  { command: "carrito", description: "Ver y modificar el carrito" },
  { command: "pedidos", description: "Consultar mis pedidos" },
  { command: "cancelar", description: "Cancelar el pedido en curso" },
  { command: "chatid", description: "Ver el ID de este chat" },
];

export const registerBotCommands = (bot: Telegraf): Promise<true> =>
  bot.telegram.setMyCommands(BOT_COMMANDS);
