import type { HandlerDependencies } from "../../types/bot.js";
import { answerCallback, replyView, sendView } from "../../utils/telegram.js";
import { buildFallbackView, buildMenuView, buildUnknownCommandView } from "../views/main.view.js";
import { getCartCount } from "./cart.handler.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handleUnknownText = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const text = ctx.text?.trim() ?? "";
    const isCommand = text.startsWith("/");
    const cartCount = await getCartCount(dependencies, ctx);

    await replyView(
      ctx,
      isCommand ? buildUnknownCommandView(cartCount) : buildFallbackView(cartCount),
    );
  });

export const handleUnknownCallback = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    dependencies.logger.debug("Callback no reconocido");
    await answerCallback(ctx, "Opción no disponible");
    const cartCount = await getCartCount(dependencies, ctx);
    await sendView(ctx, buildMenuView(cartCount));
  });
