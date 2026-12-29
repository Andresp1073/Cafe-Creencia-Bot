import { ApiError } from "../../services/api/http-client.js";
import type { HandlerDependencies } from "../../types/bot.js";
import { parsePage, parseQty } from "../../utils/callback-data.js";
import {
  answerCallback,
  editProductView,
  sendProductView,
  sendView,
} from "../../utils/telegram.js";
import { buildProductUnavailableView, buildProductView } from "../views/product.view.js";
import { buildFallbackView } from "../views/main.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

export const handleProduct = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1));
    const productId = readMatch(ctx, 2);

    if (!page || !productId) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);

    try {
      const product = await dependencies.catalog.getProduct(productId);
      await sendProductView(ctx, buildProductView(product, page), dependencies.logger);
    } catch (error) {
      if (error instanceof ApiError && error.code === "NOT_FOUND") {
        await sendView(ctx, buildProductUnavailableView(page));
        return;
      }
      throw error;
    }
  });

export const handleProductPick = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1));
    const productId = readMatch(ctx, 2);
    const variantId = readMatch(ctx, 3);
    const qty = parseQty(readMatch(ctx, 4)) ?? 1;

    if (!page || !productId || !variantId) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    await answerCallback(ctx);
    try {
      const product = await dependencies.catalog.getProduct(productId);
      await sendProductView(
        ctx,
        buildProductView(product, page, variantId, qty),
        dependencies.logger,
      );
    } catch (error) {
      if (error instanceof ApiError && error.code === "NOT_FOUND") {
        await sendView(ctx, buildProductUnavailableView(page));
        return;
      }
      throw error;
    }
  });

export const handleProductQuantity = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const page = parsePage(readMatch(ctx, 1));
    const productId = readMatch(ctx, 2);
    const variantId = readMatch(ctx, 3);
    const qty = parseQty(readMatch(ctx, 4));
    const action = readMatch(ctx, 5);
    let callbackAnswered = false;
    const answer = async (text?: string): Promise<void> => {
      if (!callbackAnswered) {
        await answerCallback(ctx, text);
        callbackAnswered = true;
      }
    };

    if (!page || !productId || !variantId || qty === null) {
      await answer("Opción no disponible");
      return;
    }

    if (action === "s") {
      await answer();
      return;
    }

    try {
      const product = await dependencies.catalog.getProduct(productId);
      const variant = product.variants.find((candidate) => candidate.id === variantId);

      if (!variant || (variant.stock !== null && variant.stock <= 0)) {
        await answer("Esta presentación ya no está disponible.");
        return;
      }

      const maxQty = Math.min(99, variant.stock ?? 99);
      if (action === "d" && qty <= 1) {
        await answer("La cantidad mínima es 1.");
        return;
      }
      if (action === "i" && qty >= maxQty) {
        await answer(`Alcanzaste el stock máximo (${maxQty} und.).`);
        return;
      }
      if (action !== "i" && action !== "d") {
        await answer("Opción no disponible");
        return;
      }

      const nextQty = qty + (action === "i" ? 1 : -1);
      if (nextQty < 1) {
        await answer("La cantidad mínima es 1.");
        return;
      }
      if (nextQty > maxQty) {
        await answer(`Alcanzaste el stock máximo (${maxQty} und.).`);
        return;
      }

      await answer();
      await editProductView(ctx, buildProductView(product, page, variantId, nextQty));
    } catch (error) {
      await answer();
      throw error;
    }
  });
