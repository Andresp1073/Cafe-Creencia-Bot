import type { HandlerDependencies } from "../../types/bot.js";
import { parsePage } from "../../utils/callback-data.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import {
  buildFlavorDetailView,
  buildFlavorUnavailableView,
  buildFlavorsView,
} from "../views/flavors.view.js";
import { buildFallbackView } from "../views/main.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handleFlavors = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const flavors = await dependencies.catalog.listFlavors();
    await sendView(ctx, buildFlavorsView(flavors, 1));
  });

export const handleFlavorsPage = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx));

    if (!page) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    const flavors = await dependencies.catalog.listFlavors();
    await sendView(ctx, buildFlavorsView(flavors, page));
  });

export const handleFlavorDetail = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1));
    const flavorId = readMatch(ctx, 2);

    if (!page || !flavorId) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    const flavors = await dependencies.catalog.listFlavors();
    const flavor = flavors.find((candidate) => candidate.id === flavorId);

    if (!flavor) {
      await sendView(ctx, buildFlavorUnavailableView(page));
      return;
    }

    await sendView(ctx, buildFlavorDetailView(flavor, page));
  });
