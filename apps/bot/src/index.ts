import { parseAdminIdList } from "./bot/admin-auth.js";
import { createBot } from "./bot/bot.js";
import { registerBotCommands } from "./bot/commands.js";
import { loadEnv } from "./config/env.js";
import { createHttpClient } from "./services/api/http-client.js";
import { createBotApiService } from "./services/bot-api/bot-api.service.js";
import { startNotificationWorker } from "./services/notifications/worker.js";
import { summarizeError } from "./utils/errors.js";
import { createLogger } from "./utils/logger.js";

const start = async (): Promise<void> => {
  const env = loadEnv();
  const logger = createLogger(env.LOG_LEVEL, { service: "cafe-creencia-bot" });
  const http = createHttpClient({
    baseUrl: env.API_BASE_URL,
    timeoutMs: env.BOT_API_TIMEOUT_MS,
    serviceSecret: env.BOT_API_SECRET,
  });
  const api = createBotApiService(http);
  const adminChatIds = parseAdminIdList(env.TELEGRAM_ADMIN_CHAT_ID);
  const adminUserIds = parseAdminIdList(env.TELEGRAM_ADMIN_USER_IDS);

  const bot = createBot({
    token: env.TELEGRAM_BOT_TOKEN,
    logger,
    api,
    apiBaseUrl: env.API_BASE_URL,
    apiTimeoutMs: env.BOT_API_TIMEOUT_MS,
    botApiSecret: env.BOT_API_SECRET,
    adminChatIds,
    adminUserIds,
  });

  try {
    await registerBotCommands(bot);
    logger.info("Comandos del bot registrados");
  } catch (error) {
    logger.warn("No se pudieron registrar los comandos del bot", {
      error: summarizeError(error),
    });
  }

  const stopNotificationWorker =
    adminChatIds.length > 0
      ? startNotificationWorker({
          bot,
          api,
          logger,
          adminChatIds,
        })
      : undefined;

  if (!stopNotificationWorker) {
    logger.warn(
      "TELEGRAM_ADMIN_CHAT_ID no esta configurado; las notificaciones de pedidos quedaran pendientes",
    );
  }

  if (adminChatIds.some((id) => id.startsWith("-")) && adminUserIds.length === 0) {
    logger.warn(
      "TELEGRAM_ADMIN_CHAT_ID incluye chats grupales sin TELEGRAM_ADMIN_USER_IDS; los botones administrativos rechazaran las acciones",
    );
  }

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info("Deteniendo el bot", { signal });
    stopNotificationWorker?.();

    try {
      bot.stop(signal);
    } catch (error) {
      logger.error("Error al detener el bot", { error: summarizeError(error) });
    }
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  logger.info("Iniciando bot en modo polling", { apiBaseUrl: env.API_BASE_URL });
  await bot.launch({ dropPendingUpdates: false });
  logger.info("Bot detenido");
};

start().catch((error: unknown) => {
  const logger = createLogger("error", { service: "cafe-creencia-bot" });
  logger.error("No se pudo iniciar el bot", { error: summarizeError(error) });
  process.exitCode = 1;
});
