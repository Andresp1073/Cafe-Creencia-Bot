import { timingSafeEqual } from "node:crypto";

import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { AppError, unauthorized } from "../utils/app-error.js";

const HEADER = "x-bot-service-secret";

const secretsMatch = (received: string, expected: string): boolean => {
  const receivedBuffer = Buffer.from(received, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  if (receivedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(receivedBuffer, expectedBuffer);
};

export const authenticateBotService: RequestHandler = (req, _res, next) => {
  const expected = env.BOT_SERVICE_SECRET;

  if (!expected) {
    next(
      new AppError(
        "El acceso interno del bot no esta configurado",
        503,
        "BOT_SERVICE_NOT_CONFIGURED",
      ),
    );
    return;
  }

  const header = req.headers[HEADER];
  const received = Array.isArray(header) ? header[0] : header;

  if (!received || !secretsMatch(received, expected)) {
    next(unauthorized("Credencial de servicio invalida"));
    return;
  }

  next();
};
