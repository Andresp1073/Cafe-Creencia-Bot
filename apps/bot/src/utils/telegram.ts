import type { Context } from "telegraf";

import type { BotView, ProductView } from "../types/bot.js";
import { MAX_TELEGRAM_CAPTION_LENGTH } from "../config/constants.js";
import type { Logger } from "./logger.js";
import { summarizeError } from "./errors.js";

const errorText = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return typeof error === "string" ? error : "";
};

const isMessageNotModified = (error: unknown): boolean =>
  errorText(error).toLowerCase().includes("message is not modified");

const isNoTextToEdit = (error: unknown): boolean =>
  errorText(error).toLowerCase().includes("there is no text in the message to edit");

export const replyView = async (ctx: Context, view: BotView): Promise<void> => {
  await ctx.reply(view.text, {
    parse_mode: "HTML",
    reply_markup: view.keyboard,
  });
};

export const sendView = async (ctx: Context, view: BotView): Promise<void> => {
  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(view.text, {
        parse_mode: "HTML",
        reply_markup: view.keyboard,
      });
      return;
    } catch (error) {
      if (isMessageNotModified(error)) {
        return;
      }
      if (isNoTextToEdit(error)) {
        try {
          await ctx.deleteMessage();
        } catch {
          // ignore
        }
      }
    }
  }

  await replyView(ctx, view);
};

export const sendProductView = async (
  ctx: Context,
  view: ProductView,
  logger: Logger,
): Promise<void> => {
  const extra = {
    parse_mode: "HTML" as const,
    reply_markup: view.keyboard,
  };

  if (view.photoUrl) {
    try {
      if (view.text.length <= MAX_TELEGRAM_CAPTION_LENGTH) {
        await ctx.replyWithPhoto(view.photoUrl, {
          caption: view.text,
          ...extra,
        });
        return;
      }

      await ctx.replyWithPhoto(view.photoUrl, {
        caption: view.shortCaption,
        parse_mode: "HTML",
      });
      await ctx.reply(view.text, extra);
      return;
    } catch (error) {
      logger.warn("No se pudo enviar la imagen del producto", {
        error: summarizeError(error),
      });
    }
  }

  await ctx.reply(view.text, extra);
};

export const editProductView = async (ctx: Context, view: ProductView): Promise<void> => {
  const callbackQuery = ctx.callbackQuery;
  const message = callbackQuery && "message" in callbackQuery ? callbackQuery.message : undefined;
  const extra = {
    parse_mode: "HTML" as const,
    reply_markup: view.keyboard,
  };

  if (message && "photo" in message) {
    await ctx.editMessageCaption(view.text, extra);
    return;
  }

  await ctx.editMessageText(view.text, extra);
};

export const answerCallback = async (ctx: Context, text?: string): Promise<void> => {
  if (!ctx.callbackQuery) {
    return;
  }

  try {
    if (text) {
      await ctx.answerCbQuery(text);
    } else {
      await ctx.answerCbQuery();
    }
  } catch {
    return;
  }
};
