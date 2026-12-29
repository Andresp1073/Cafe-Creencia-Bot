import type { Context } from "telegraf";

import { extractTelegramIdentity } from "../../services/customers/customer-identity.js";
import type { BotApiService, HandlerDependencies } from "../../types/bot.js";
import { summarizeError } from "../../utils/errors.js";
import { answerCallback, sendView } from "../../utils/telegram.js";
import { parseQty } from "../../utils/callback-data.js";
import { buildCartAddedView, buildCartClearView, buildCartView } from "../views/cart.view.js";
import { buildFallbackView } from "../views/main.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling } from "./with-error-handling.js";

const requireApi = (dependencies: HandlerDependencies): BotApiService => {
  if (!dependencies.api) {
    throw new Error("El servicio interno del bot no esta configurado");
  }

  return dependencies.api;
};

export const getCartCount = async (dependencies: HandlerDependencies, ctx: Context) => {
  const identity = extractTelegramIdentity(ctx.from);

  if (!identity || !dependencies.api) {
    return 0;
  }

  try {
    return (await dependencies.api.getCart(identity.telegramId)).itemCount;
  } catch (error) {
    dependencies.logger.warn("No se pudo cargar contador de carrito", {
      error: summarizeError(error),
    });
    return 0;
  }
};

const identifyFrom = async (ctx: Context, api: BotApiService) => {
  const identity = extractTelegramIdentity(ctx.from);

  if (!identity) {
    await answerCallback(ctx, "No se pudo identificar tu usuario");
    return null;
  }

  await api.identify(identity);
  return identity;
};

export const handleCart = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const api = requireApi(dependencies);
    const identity = await identifyFrom(ctx, api);

    if (!identity) {
      return;
    }

    const cart = await api.getCart(identity.telegramId);
    await sendView(ctx, buildCartView(cart));
  });

export const handleCartAdd = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const variantId = readMatch(ctx, 1);
    const qty = parseQty(readMatch(ctx, 2)) ?? 1;
    const api = requireApi(dependencies);

    if (!variantId) {
      await answerCallback(ctx, "Producto no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    const identity = await identifyFrom(ctx, api);

    if (!identity) {
      return;
    }

    const cart = await api.addToCart(identity.telegramId, variantId, qty);
    const productName = cart.items.find((item) => item.variantId === variantId)?.productName;
    await answerCallback(ctx, `Agregado al carrito (${qty})`);
    await sendView(ctx, buildCartAddedView(cart, productName));
  });

export const handleCartChange = (dependencies: HandlerDependencies, delta: 1 | -1) =>
  withErrorHandling(dependencies, async (ctx) => {
    const variantId = readMatch(ctx, 1);
    const api = requireApi(dependencies);

    if (!variantId) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    const identity = await identifyFrom(ctx, api);

    if (!identity) {
      return;
    }

    const cart = await api.changeCartItem(identity.telegramId, variantId, delta);
    await answerCallback(ctx);
    await sendView(ctx, buildCartView(cart));
  });

export const handleCartRemove = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const variantId = readMatch(ctx, 1);
    const api = requireApi(dependencies);

    if (!variantId) {
      await answerCallback(ctx, "Opción no disponible");
      await sendView(ctx, buildFallbackView());
      return;
    }

    const identity = await identifyFrom(ctx, api);

    if (!identity) {
      return;
    }

    const cart = await api.removeCartItem(identity.telegramId, variantId);
    await answerCallback(ctx, "Producto eliminado");
    await sendView(ctx, buildCartView(cart));
  });

export const handleCartClear = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const api = requireApi(dependencies);
    const identity = await identifyFrom(ctx, api);

    if (!identity) {
      return;
    }

    const cart = await api.getCart(identity.telegramId);
    await answerCallback(ctx);

    if (cart.items.length === 0) {
      await sendView(ctx, buildCartView(cart));
      return;
    }

    await sendView(ctx, buildCartClearView(cart));
  });

export const handleCartClearConfirm = (dependencies: HandlerDependencies) =>
  withErrorHandling(dependencies, async (ctx) => {
    const api = requireApi(dependencies);
    const identity = await identifyFrom(ctx, api);

    if (!identity) {
      return;
    }

    const cart = await api.clearCart(identity.telegramId);
    await answerCallback(ctx, "Carrito vaciado");
    await sendView(ctx, buildCartView(cart));
  });
