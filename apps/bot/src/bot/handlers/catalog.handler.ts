import type { Context } from "telegraf";

import type { HandlerDependencies } from "../../types/bot.js";
import { parsePage } from "../../utils/callback-data.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { buildCatalogView } from "../views/catalog.view.js";
import { buildFallbackView } from "../views/main.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

const showCatalog = async (
  ctx: Context,
  page: number,
  dependencies: HandlerDependencies,
): Promise<void> => {
  const products = await dependencies.catalog.listProducts(page);
  await sendView(ctx, buildCatalogView(products, page));
};

export const handleCatalog = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    await showCatalog(ctx, 1, dependencies);
  });

export const handleCatalogPage = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx));

    if (!page) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    await showCatalog(ctx, page, dependencies);
  });
