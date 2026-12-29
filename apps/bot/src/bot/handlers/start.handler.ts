import { extractTelegramIdentity } from "../../services/customers/customer-identity.js";
import type { HandlerDependencies } from "../../types/bot.js";
import { summarizeError } from "../../utils/errors.js";
import { replyView } from "../../utils/telegram.js";
import { buildWelcomeView } from "../views/main.view.js";
import { getCartCount } from "./cart.handler.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handleStart = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const identity = extractTelegramIdentity(ctx.from);

    if (identity) {
      dependencies.logger.info("Cliente identificado", {
        telegramId: identity.telegramId,
        usernamePresent: identity.username !== null,
      });

      if (dependencies.api) {
        try {
          await dependencies.api.identify(identity);
        } catch (error) {
          dependencies.logger.warn("No se pudo registrar el cliente en la API", {
            error: summarizeError(error),
          });
        }
      }
    }

    const cartCount = await getCartCount(dependencies, ctx);
    await replyView(ctx, buildWelcomeView(identity?.displayName, cartCount));
  });
