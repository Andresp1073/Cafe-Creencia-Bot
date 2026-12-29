import type { HandlerDependencies } from "../../types/bot.js";
import { parsePage } from "../../utils/callback-data.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { buildFallbackView } from "../views/main.view.js";
import {
  buildPresentationDetailView,
  buildPresentationUnavailableView,
  buildPresentationsView,
} from "../views/presentations.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handlePresentations = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const presentations = await dependencies.catalog.listPresentations();
    await sendView(ctx, buildPresentationsView(presentations, 1));
  });

export const handlePresentationsPage = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx));

    if (!page) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    const presentations = await dependencies.catalog.listPresentations();
    await sendView(ctx, buildPresentationsView(presentations, page));
  });

export const handlePresentationDetail = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1));
    const presentationId = readMatch(ctx, 2);

    if (!page || !presentationId) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    const presentations = await dependencies.catalog.listPresentations();
    const presentation = presentations.find((candidate) => candidate.id === presentationId);

    if (!presentation) {
      await sendView(ctx, buildPresentationUnavailableView(page));
      return;
    }

    const variants = await dependencies.catalog.listVariantsByPresentation(presentationId, 1);
    await sendView(ctx, buildPresentationDetailView(presentation, variants, page));
  });
