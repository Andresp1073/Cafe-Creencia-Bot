import type { HandlerDependencies } from "../../types/bot.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { buildMenuView } from "../views/main.view.js";
import { getCartCount } from "./cart.handler.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handleMenu = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const cartCount = await getCartCount(dependencies, ctx);
    await sendView(ctx, buildMenuView(cartCount));
  });
