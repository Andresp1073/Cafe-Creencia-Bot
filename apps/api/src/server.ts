import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger, serializeErrorForLog } from "./lib/logger.js";
import { getOrderStreamManager } from "./lib/order-streams.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  logger.info(
    { port: env.API_PORT, host: env.API_HOST, env: env.NODE_ENV },
    "API de Cafe Creencia escuchando",
  );
});

const shutdown = (signal: string) => {
  logger.info({ signal }, "Cerrando la API");

  const forceExit = setTimeout(() => {
    logger.error("Cierre forzado por tiempo de espera");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  getOrderStreamManager(app).closeAll();

  server.close(() => {
    void prisma
      .$disconnect()
      .catch((error: unknown) =>
        logger.error({ err: serializeErrorForLog(error) }, "Error al desconectar Prisma"),
      )
      .finally(() => process.exit(0));
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  logger.error({ err: serializeErrorForLog(reason) }, "Promesa rechazada sin manejar");
});
