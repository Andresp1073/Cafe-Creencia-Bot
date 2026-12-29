import { Telegraf } from "telegraf";

import { createHttpClient } from "../services/api/http-client.js";
import { createBotApiService } from "../services/bot-api/bot-api.service.js";
import { createCatalogService } from "../services/catalog/catalog.service.js";
import type { BotApiService, CatalogService } from "../types/bot.js";
import { CALLBACK } from "../utils/callback-data.js";
import { summarizeError } from "../utils/errors.js";
import type { Logger } from "../utils/logger.js";
import { handleAdminOrderReady, handleAdminOrderStatus } from "./handlers/admin-order.handler.js";
import {
  handleCart,
  handleCartAdd,
  handleCartChange,
  handleCartClear,
  handleCartClearConfirm,
  handleCartRemove,
} from "./handlers/cart.handler.js";
import { handleCatalog, handleCatalogPage } from "./handlers/catalog.handler.js";
import { createCheckoutFlow } from "./handlers/checkout.handler.js";
import {
  handleFlavorDetail,
  handleFlavors,
  handleFlavorsPage,
} from "./handlers/flavors.handler.js";
import { handleHelp } from "./handlers/help.handler.js";
import { handleMenu } from "./handlers/menu.handler.js";
import {
  handleOrderCancelConfirm,
  handleOrderCancelPrompt,
  handleOrderDetail,
  handleOrders,
} from "./handlers/orders.handler.js";
import { handlePrices, handlePricesPage } from "./handlers/prices.handler.js";
import {
  handlePresentationDetail,
  handlePresentations,
  handlePresentationsPage,
} from "./handlers/presentations.handler.js";
import {
  handleProduct,
  handleProductPick,
  handleProductQuantity,
} from "./handlers/product.handler.js";
import { handleStart } from "./handlers/start.handler.js";
import { handleUnknownCallback, handleUnknownText } from "./handlers/fallback.handler.js";

export interface CreateBotOptions {
  token: string;
  logger: Logger;
  catalog?: CatalogService;
  api?: BotApiService;
  apiBaseUrl?: string;
  apiTimeoutMs?: number;
  botApiSecret?: string;
  adminChatIds?: string[];
  adminUserIds?: string[];
}

export const createBot = ({
  token,
  logger,
  catalog,
  api,
  apiBaseUrl = "http://localhost:3000",
  apiTimeoutMs = 8000,
  botApiSecret,
  adminChatIds = [],
  adminUserIds = [],
}: CreateBotOptions): Telegraf => {
  const http = createHttpClient({
    baseUrl: apiBaseUrl,
    timeoutMs: apiTimeoutMs,
    serviceSecret: botApiSecret,
  });

  const catalogService = catalog ?? createCatalogService(http);
  const botApiService = api ?? createBotApiService(http);
  const dependencies = { catalog: catalogService, logger, api: botApiService };
  const checkout = createCheckoutFlow(dependencies);
  const bot = new Telegraf(token);

  bot.command("start", handleStart(dependencies));
  bot.command("menu", handleMenu(dependencies));
  bot.command("help", handleHelp(dependencies));
  bot.command("carrito", handleCart(dependencies));
  bot.command("pedidos", handleOrders(dependencies));
  bot.command("cancelar", checkout.cancelCommand);
  bot.command("chatid", async (ctx) => {
    await ctx.reply(`Chat ID: ${ctx.chat.id}`);
  });

  bot.action(CALLBACK.MENU, handleMenu(dependencies));
  bot.action(CALLBACK.CATALOG, handleCatalog(dependencies));
  bot.action(/^cat:page:(\d+)$/, handleCatalogPage(dependencies));
  bot.action(/^prod:(\d+):([A-Za-z0-9_-]{1,40})$/, handleProduct(dependencies));
  bot.action(
    /^pv:(\d+):([A-Za-z0-9_-]{1,40}):([A-Za-z0-9_-]{1,40}):(\d{1,2})$/,
    handleProductPick(dependencies),
  );
  bot.action(
    /^pq:(\d+):([A-Za-z0-9_-]{1,40}):([A-Za-z0-9_-]{1,40}):(\d{1,2}):(i|d|s)$/,
    handleProductQuantity(dependencies),
  );

  bot.action(CALLBACK.FLAVORS, handleFlavors(dependencies));
  bot.action(/^flav:page:(\d+)$/, handleFlavorsPage(dependencies));
  bot.action(/^flav:(\d+):([A-Za-z0-9_-]{1,40})$/, handleFlavorDetail(dependencies));

  bot.action(CALLBACK.PRESENTATIONS, handlePresentations(dependencies));
  bot.action(/^pres:page:(\d+)$/, handlePresentationsPage(dependencies));
  bot.action(/^pres:(\d+):([A-Za-z0-9_-]{1,40})$/, handlePresentationDetail(dependencies));

  bot.action(CALLBACK.PRICES, handlePrices(dependencies));
  bot.action(/^prices:(\d+)$/, handlePricesPage(dependencies));

  bot.action(CALLBACK.HELP, handleHelp(dependencies));

  bot.action(CALLBACK.CART, handleCart(dependencies));
  bot.action(/^cart:add:([A-Za-z0-9_-]{1,40}):(\d{1,2})$/, handleCartAdd(dependencies));
  bot.action(/^cart:add:([A-Za-z0-9_-]{1,40})$/, handleCartAdd(dependencies));
  bot.action(/^cart:inc:([A-Za-z0-9_-]{1,40})$/, handleCartChange(dependencies, 1));
  bot.action(/^cart:dec:([A-Za-z0-9_-]{1,40})$/, handleCartChange(dependencies, -1));
  bot.action(/^cart:del:([A-Za-z0-9_-]{1,40})$/, handleCartRemove(dependencies));
  bot.action("cart:clear:yes", handleCartClearConfirm(dependencies));
  bot.action("cart:clear", handleCartClear(dependencies));

  bot.action("checkout:start", checkout.start);
  bot.action(/^checkout:method:(PICKUP|DELIVERY)$/, checkout.method);
  bot.action(/^checkout:consent:(yes|no)$/, checkout.consent);
  bot.action(/^checkout:pay:([A-Za-z0-9_-]{1,40})$/, checkout.payment);
  bot.action("checkout:confirm", checkout.confirm);
  bot.action("checkout:edit", checkout.edit);
  bot.action("checkout:cancel", checkout.cancel);

  bot.action(CALLBACK.ORDERS, handleOrders(dependencies));
  bot.action(/^orders:page:(\d+)$/, handleOrders(dependencies));
  bot.action(
    /^order:cancel:yes:(\d{1,4}):([A-Za-z0-9_-]{1,40})$/,
    handleOrderCancelConfirm(dependencies),
  );
  bot.action(
    /^order:cancel:(\d{1,4}):([A-Za-z0-9_-]{1,40})$/,
    handleOrderCancelPrompt(dependencies),
  );
  bot.action(/^order:(\d{1,4}):([A-Za-z0-9_-]{1,40})$/, handleOrderDetail(dependencies));

  bot.action(
    /^admin:ready:([A-Za-z0-9_-]{1,40})$/,
    handleAdminOrderReady(dependencies, adminChatIds, adminUserIds),
  );
  bot.action(
    /^as:([A-Za-z0-9_-]{1,40}):([a-z])$/,
    handleAdminOrderStatus(dependencies, adminChatIds, adminUserIds),
  );

  const fallbackText = handleUnknownText(dependencies);
  bot.on("text", async (ctx) => {
    if (await checkout.text(ctx)) {
      return;
    }

    await fallbackText(ctx);
  });
  bot.on("callback_query", handleUnknownCallback(dependencies));

  bot.catch((error, ctx) => {
    logger.error("Error no controlado del bot", {
      updateType: ctx.updateType,
      error: summarizeError(error),
    });
  });

  return bot;
};
