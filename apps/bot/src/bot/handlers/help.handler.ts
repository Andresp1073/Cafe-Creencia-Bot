import type { HandlerDependencies } from "../../types/bot.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { buildHelpView } from "../views/main.view.js";
import { getCartCount } from "./cart.handler.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handleHelp = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const cartCount = await getCartCount(dependencies, ctx);
    await sendView(ctx, buildHelpView(cartCount));
  });
