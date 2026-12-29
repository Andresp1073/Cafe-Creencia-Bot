import type { HandlerDependencies } from "../../types/bot.js";
import { parsePage } from "../../utils/callback-data.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { buildFallbackView } from "../views/main.view.js";
import { buildPricesView } from "../views/prices.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

const showPrices = async (
  dependencies: HandlerDependencies,
  page: number,
  ctx: Parameters<typeof sendView>[0],
): Promise<void> => {
  const variants = await dependencies.catalog.listPricedVariants(page);
  await sendView(ctx, buildPricesView(variants, page));
};

export const handlePrices = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    await showPrices(dependencies, 1, ctx);
  });

export const handlePricesPage = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx));

    if (!page) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    await showPrices(dependencies, page, ctx);
  });
