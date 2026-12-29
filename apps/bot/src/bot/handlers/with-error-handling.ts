import type { Context } from "telegraf";

import type { HandlerDependencies } from "../../types/bot.js";
import { summarizeError, userMessageForError } from "../../utils/errors.js";
import { sendView } from "../../utils/telegram.js";
import { buildErrorView } from "../views/main.view.js";

export type BotHandler = (ctx: Context) => Promise<void>;

export const withErrorHandling = (
  { logger }: HandlerDependencies,
  handler: BotHandler,
): BotHandler => {
  return async (ctx) => {
    try {
      await handler(ctx);
    } catch (error) {
      logger.error("Error al procesar la actualizacion", {
        updateType: ctx.updateType,
        error: summarizeError(error),
      });

      try {
        await sendView(ctx, buildErrorView(userMessageForError(error)));
      } catch (replyError) {
        logger.error("No se pudo enviar el mensaje de error al usuario", {
          error: summarizeError(replyError),
        });
      }
    }
  };
};
