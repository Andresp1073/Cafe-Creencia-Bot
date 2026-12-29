import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createBot, type CreateBotOptions } from "../../src/bot/bot.js";
import { ApiError } from "../../src/services/api/http-client.js";
import type {
  BotApiService,
  Cart,
  CatalogService,
  Notification,
  Order,
} from "../../src/types/bot.js";
import { createLogger } from "../../src/utils/logger.js";
import {
  caramelFlavor,
  chocolateFlavor,
  classicProduct,
  largePresentation,
  makeProductsPage,
  makeVariantsPage,
  smallPresentation,
  specialProduct,
} from "../fixtures/catalog.js";
import {
  BOT_INFO,
  makeCallbackUpdate,
  makeTextUpdate,
  mockTelegramApi,
  TELEGRAM_USER,
  type TelegramCall,
} from "../helpers/telegram.js";

const makeCatalog = (): CatalogService => ({
  listProducts: vi.fn(async () => makeProductsPage()),
  getProduct: vi.fn(async () => classicProduct),
  listFlavors: vi.fn(async () => [chocolateFlavor, caramelFlavor]),
  listPresentations: vi.fn(async () => [smallPresentation, largePresentation]),
  listPricedVariants: vi.fn(async () => makeVariantsPage()),
  listVariantsByPresentation: vi.fn(async () => makeVariantsPage()),
});

const sampleCart = (): Cart => ({
  items: [
    {
      variantId: "var_001",
      quantity: 1,
      productName: "Cafe Clasico",
      flavorName: "Chocolate",
      presentationName: "250 g",
      presentationWeightGrams: 250,
      unitPriceCents: 185000,
      lineTotalCents: 185000,
      stock: 10,
      available: true,
    },
  ],
  itemCount: 1,
  subtotalCents: 185000,
  deliveryMethod: "PICKUP",
  deliveryFeeCents: 0,
  deliveryFeeConfigured: true,
  totalCents: 185000,
});

const sampleOrder = (): Order => ({
  id: "ord_001",
  orderNumber: "PED-0001",
  status: "PENDING",
  deliveryMethod: "PICKUP",
  subtotalCents: 185000,
  discountCents: 0,
  deliveryFeeCents: 0,
  totalCents: 185000,
  customerName: "Ana Perez",
  customerPhone: "+57 300 123 4567",
  deliveryName: "Ana Perez",
  deliveryPhone: "+57 300 123 4567",
  deliveryAddress: null,
  deliveryCity: null,
  deliveryNotes: null,
  createdAt: "2026-12-09T15:00:00.000Z",
  updatedAt: "2026-12-09T15:00:00.000Z",
  items: [
    {
      id: "item_001",
      variantId: "var_001",
      productName: "Cafe Clasico",
      flavorName: "Chocolate",
      presentationName: "250 g",
      variantName: "Chocolate 250 g",
      orderId: "ord_001",
      sku: null,
      unitPriceCents: 185000,
      quantity: 1,
      lineTotalCents: 185000,
      createdAt: "2026-12-09T15:00:00.000Z",
    },
  ],
});

const makeNotification = (): Notification => ({
  id: "ntf_001",
  type: "ORDER_CREATED",
  channel: "TELEGRAM",
  status: "SENT",
  attempts: 1,
  payload: null,
  errorMessage: null,
  sentAt: "2026-12-09T15:00:00.000Z",
  createdAt: "2026-12-09T15:00:00.000Z",
  updatedAt: "2026-12-09T15:00:00.000Z",
});

const makeApi = (): BotApiService => ({
  identify: vi.fn(async () => ({
    id: "cus_001",
    telegramId: "777000111",
    telegramUsername: "ana_test",
    name: "Ana Perez",
    phone: null,
    email: null,
    isActive: true,
    createdAt: "2026-12-09T15:00:00.000Z",
    updatedAt: "2026-12-09T15:00:00.000Z",
  })),
  getCustomer: vi.fn(async () => ({
    id: "cus_001",
    telegramId: "777000111",
    telegramUsername: "ana_test",
    name: "Ana Perez",
    phone: null,
    email: null,
    isActive: true,
    createdAt: "2026-12-09T15:00:00.000Z",
    updatedAt: "2026-12-09T15:00:00.000Z",
  })),
  saveConsent: vi.fn(async () => ({
    id: "cus_001",
    telegramId: "777000111",
    telegramUsername: "ana_test",
    name: "Ana Perez",
    phone: null,
    email: null,
    isActive: true,
    createdAt: "2026-12-09T15:00:00.000Z",
    updatedAt: "2026-12-09T15:00:00.000Z",
  })),
  listPaymentMethods: vi.fn(async () => [{ code: "cash", label: "Efectivo en entrega" }]),
  previewOrder: vi.fn(async () => {
    const cart = sampleCart();
    return {
      customer: {
        name: "Ana Perez",
        phone: "+57 300 123 4567",
        deliveryAddress: null,
        deliveryCity: null,
        dataConsentAcceptedAt: null,
      },
      deliveryMethod: "PICKUP" as const,
      items: cart.items.map((item) => ({ ...item, sellable: true, available: true })),
      unavailable: [],
      subtotalCents: cart.subtotalCents,
      discountCents: 0,
      deliveryFeeCents: cart.deliveryFeeCents ?? 0,
      totalCents: cart.totalCents ?? cart.subtotalCents,
      canConfirm: true,
    };
  }),
  getCart: vi.fn(async () => sampleCart()),
  addToCart: vi.fn(async () => sampleCart()),
  changeCartItem: vi.fn(async () => sampleCart()),
  removeCartItem: vi.fn(async () => sampleCart()),
  clearCart: vi.fn(async () => sampleCart()),
  createOrder: vi.fn(async () => ({ order: sampleOrder(), reused: false })),
  listOrders: vi.fn(async () => ({
    data: [sampleOrder()],
    meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
  })),
  getOrder: vi.fn(async () => sampleOrder()),
  updateOrderStatus: vi.fn(async () => ({ order: sampleOrder(), changed: true })),
  cancelOrder: vi.fn(async () => ({ order: sampleOrder(), changed: true })),
  markOrderReady: vi.fn(async () => ({ order: sampleOrder(), alreadyReady: false })),
  claimNotification: vi.fn(async () => null),
  completeNotification: vi.fn(async () => makeNotification()),
});

let calls: TelegramCall[];

const setup = (
  catalog: CatalogService = makeCatalog(),
  api: BotApiService = makeApi(),
  adminOptions: Pick<CreateBotOptions, "adminChatIds" | "adminUserIds"> = {
    adminChatIds: [String(TELEGRAM_USER.id)],
    adminUserIds: [String(TELEGRAM_USER.id)],
  },
) => {
  const bot = createBot({
    token: "123456789:TEST_TOKEN_VALUE",
    logger: createLogger("silent"),
    catalog,
    api,
    apiBaseUrl: "http://127.0.0.1:3000",
    ...adminOptions,
  });

  bot.botInfo = BOT_INFO;
  return { bot, catalog, api };
};

const findCall = (method: string): TelegramCall | undefined =>
  calls.find((call) => call.method === method);

const textOf = (call: TelegramCall | undefined): string => {
  const text = call?.payload.text ?? call?.payload.caption;
  return typeof text === "string" ? text : "";
};

beforeEach(() => {
  calls = mockTelegramApi().calls;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("routing del bot", () => {
  it("responde /start y registra al cliente", async () => {
    const { bot, catalog, api } = setup();

    await bot.handleUpdate(makeTextUpdate("/start"));

    expect(textOf(findCall("sendMessage"))).toContain("Bienvenido a");
    expect(findCall("sendMessage")?.payload.parse_mode).toBe("HTML");
    expect(vi.mocked(api.identify)).toHaveBeenCalledWith(
      expect.objectContaining({ telegramId: "777000111" }),
    );
    expect(vi.mocked(catalog.listProducts)).not.toHaveBeenCalled();
  });

  it("abre el catalogo desde el menu y pagina con callbacks", async () => {
    const { bot, catalog } = setup();

    await bot.handleUpdate(makeCallbackUpdate("menu:catalog"));

    expect(vi.mocked(catalog.listProducts)).toHaveBeenCalledWith(1);
    const edit = findCall("editMessageText");
    expect(textOf(edit)).toBe("☕ <b>Nuestro catálogo</b>");
    expect(JSON.stringify(edit?.payload.reply_markup)).toContain("Ver Café Creencia Clásico");
    expect(findCall("answerCallbackQuery")).toBeDefined();
  });

  it("muestra el detalle de un producto con imagen sin preseleccionar presentación", async () => {
    const { bot, catalog } = setup();

    await bot.handleUpdate(makeCallbackUpdate("prod:1:prod_clasico"));

    expect(vi.mocked(catalog.getProduct)).toHaveBeenCalledWith("prod_clasico");
    expect(findCall("sendPhoto")?.payload.photo).toBe(
      "https://cdn.example.com/products/clasico.jpg",
    );
    expect(textOf(findCall("sendPhoto"))).toContain("250 g — $1.850 COP");
    expect(textOf(findCall("sendPhoto"))).toContain("Selecciona una presentación para continuar.");
    expect(textOf(findCall("sendPhoto"))).not.toContain("✅");
    expect(JSON.stringify(findCall("sendPhoto")?.payload.reply_markup)).toContain(
      "Chocolate · Bolsa pequeña (250 g)",
    );
    expect(JSON.stringify(findCall("sendPhoto")?.payload.reply_markup)).not.toContain("✓");
    expect(JSON.stringify(findCall("sendPhoto")?.payload.reply_markup)).not.toContain(
      "Agregar al carrito",
    );
  });

  it("marca la presentación elegida y muestra cantidad y carrito", async () => {
    const { bot } = setup();

    await bot.handleUpdate(
      makeCallbackUpdate("pv:1:prod_clasico:var_clasico_500:1", 3, "photo"),
    );

    const sent = findCall("sendPhoto");
    expect(textOf(sent)).toContain("✅ <b>500 g — $3.200 COP</b>");
    expect(textOf(sent)).toContain("Seleccionado: <b>Vainilla - Bolsa grande</b>");
    expect(textOf(sent)).not.toContain("✅ <b>250 g — $1.850 COP</b>");
    expect(JSON.stringify(sent?.payload.reply_markup)).toContain(
      "✓ Vainilla · Bolsa grande (500 g)",
    );
    expect(JSON.stringify(sent?.payload.reply_markup)).toContain("Cantidad: 1");
    expect(JSON.stringify(sent?.payload.reply_markup)).toContain("Agregar al carrito (1)");
    expect(findCall("answerCallbackQuery")).toBeDefined();
  });

  it("edita el mismo mensaje al aumentar la cantidad y actualiza sus botones", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeCallbackUpdate("pq:1:prod_clasico:var_clasico_500:1:i"));

    const edit = findCall("editMessageText");
    expect(edit?.payload.chat_id).toBe(TELEGRAM_USER.id);
    expect(edit?.payload.message_id).toBe(50);
    expect(textOf(edit)).toContain("Cantidad: <b>2</b>");
    expect(JSON.stringify(edit?.payload.reply_markup)).toContain("Cantidad: 2");
    expect(JSON.stringify(edit?.payload.reply_markup)).toContain("Agregar al carrito (2)");
    expect(findCall("sendMessage")).toBeUndefined();
    expect(findCall("answerCallbackQuery")).toBeDefined();
  });

  it("edita el caption del mismo mensaje cuando el producto tiene imagen", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeCallbackUpdate("pq:1:prod_clasico:var_clasico_500:1:i", 3, "photo"));

    const edit = findCall("editMessageCaption");
    expect(edit?.payload.chat_id).toBe(TELEGRAM_USER.id);
    expect(edit?.payload.message_id).toBe(50);
    expect(textOf(edit)).toContain("Cantidad: <b>2</b>");
    expect(JSON.stringify(edit?.payload.reply_markup)).toContain("Agregar al carrito (2)");
    expect(findCall("sendMessage")).toBeUndefined();
  });

  it("no edita el mensaje cuando la cantidad ya está en un límite", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeCallbackUpdate("pq:1:prod_clasico:var_clasico_500:1:d"));
    expect(findCall("answerCallbackQuery")?.payload.text).toBe("La cantidad mínima es 1.");
    expect(findCall("editMessageText")).toBeUndefined();

    calls = mockTelegramApi().calls;
    await bot.handleUpdate(makeCallbackUpdate("pq:1:prod_clasico:var_clasico_500:3:i"));
    expect(findCall("answerCallbackQuery")?.payload.text).toBe(
      "Alcanzaste el stock máximo (3 und.).",
    );
    expect(findCall("editMessageText")).toBeUndefined();
  });

  it("responde al botón de cantidad sin volver a enviar ni editar el producto", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeCallbackUpdate("pq:1:prod_clasico:var_clasico_500:2:s"));

    expect(findCall("answerCallbackQuery")).toBeDefined();
    expect(findCall("editMessageText")).toBeUndefined();
    expect(findCall("sendMessage")).toBeUndefined();
  });

  it("usa mensaje de texto cuando el producto no tiene imagen", async () => {
    const getProduct = vi.fn(async () => specialProduct);
    const { bot } = setup({ ...makeCatalog(), getProduct });

    await bot.handleUpdate(makeCallbackUpdate("prod:1:prod_especial"));

    expect(findCall("sendPhoto")).toBeUndefined();
    expect(textOf(findCall("sendMessage"))).toContain("Agotado");
  });

  it("responde cuando el producto ya no existe", async () => {
    const getProduct = vi.fn(async () => {
      throw new ApiError("Producto no encontrado", "NOT_FOUND", 404);
    });
    const { bot } = setup({ ...makeCatalog(), getProduct });

    await bot.handleUpdate(makeCallbackUpdate("prod:1:prod_eliminado"));

    expect(textOf(findCall("editMessageText"))).toContain("ya no está disponible");
    expect(findCall("sendPhoto")).toBeUndefined();
  });

  it("lista sabores y muestra su detalle", async () => {
    const { bot, catalog } = setup();

    await bot.handleUpdate(makeCallbackUpdate("menu:flavors"));
    await bot.handleUpdate(makeCallbackUpdate("flav:1:flv_chocolate"));

    const edits = calls.filter((call) => call.method === "editMessageText");

    expect(vi.mocked(catalog.listFlavors)).toHaveBeenCalled();
    expect(edits).toHaveLength(2);
    expect(edits.some((call) => textOf(call).includes("Notas de cacao colombiano"))).toBe(true);
  });

  it("lista presentaciones y consulta sus variantes", async () => {
    const { bot, catalog } = setup();

    await bot.handleUpdate(makeCallbackUpdate("menu:presentations"));
    await bot.handleUpdate(makeCallbackUpdate("pres:1:prs_500"));

    const edits = calls.filter((call) => call.method === "editMessageText");

    expect(vi.mocked(catalog.listVariantsByPresentation)).toHaveBeenCalledWith("prs_500", 1);
    expect(textOf(edits.at(-1))).toContain("Café Creencia Clásico");
  });

  it("pagina los precios con el numero solicitado", async () => {
    const listPricedVariants = vi.fn(async () =>
      makeVariantsPage(undefined, {
        page: 2,
        limit: 5,
        total: 12,
        totalPages: 3,
      }),
    );
    const { bot } = setup({ ...makeCatalog(), listPricedVariants });

    await bot.handleUpdate(makeCallbackUpdate("prices:2"));

    expect(listPricedVariants).toHaveBeenCalledWith(2);
    expect(textOf(findCall("editMessageText"))).toContain("Página 2 de 3");
  });

  it("rechaza paginas invalidas sin romper el flujo", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeCallbackUpdate("cat:page:0"));

    expect(findCall("answerCallbackQuery")?.payload.text).toBe("Opción no disponible");
    expect(textOf(findCall("editMessageText"))).toContain("No entendí");
  });

  it("responde a callbacks desconocidos con el menu", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeCallbackUpdate("accion:desconocida"));

    expect(textOf(findCall("editMessageText"))).toContain("Menú principal");
    expect(findCall("answerCallbackQuery")?.payload.text).toBe("Opción no disponible");
  });

  it("responde a mensajes y comandos desconocidos", async () => {
    const { bot } = setup();

    await bot.handleUpdate(makeTextUpdate("hola", 3));
    await bot.handleUpdate(makeTextUpdate("/desconocido", 4));

    const messages = calls.filter((call) => call.method === "sendMessage").map(textOf);

    expect(messages[0]).toContain("No entendí");
    expect(messages[1]).toContain("No reconozco");
  });

  it("traduce errores de red en un mensaje para el usuario", async () => {
    const listProducts = vi.fn(async () => {
      throw new ApiError("sin conexion", "NETWORK_ERROR");
    });
    const { bot } = setup({ ...makeCatalog(), listProducts });

    await bot.handleUpdate(makeCallbackUpdate("menu:catalog"));

    expect(textOf(findCall("editMessageText"))).toContain("No pudimos conectar");
  });

  it("muestra el carrito y agrega productos", async () => {
    const { bot, api } = setup();

    await bot.handleUpdate(makeCallbackUpdate("menu:cart", 10));
    await bot.handleUpdate(makeCallbackUpdate("cart:add:var_001", 11));

    expect(vi.mocked(api.getCart)).toHaveBeenCalledWith("777000111");
    expect(vi.mocked(api.addToCart)).toHaveBeenCalledWith("777000111", "var_001", 1);

    const edits = calls.filter((call) => call.method === "editMessageText");
    expect(textOf(edits.at(-1))).toContain("Cafe Clasico");
  });

  it("completa el checkout con consentimiento y pago, y crea el pedido con una clave idempotente", async () => {
    const { bot, api } = setup();

    await bot.handleUpdate(makeCallbackUpdate("checkout:start", 20));
    await bot.handleUpdate(makeCallbackUpdate("checkout:method:PICKUP", 21));

    const consentEdits = calls.filter((call) => call.method === "editMessageText");
    expect(textOf(consentEdits.at(-1))).toContain("Autorización de datos");

    await bot.handleUpdate(makeCallbackUpdate("checkout:confirm", 22));
    expect(vi.mocked(api.createOrder)).not.toHaveBeenCalled();

    await bot.handleUpdate(makeCallbackUpdate("checkout:consent:yes", 23));
    await bot.handleUpdate(makeCallbackUpdate("checkout:confirm", 24));

    expect(vi.mocked(api.saveConsent)).toHaveBeenCalledWith("777000111", "telegram_bot_checkout");
    expect(vi.mocked(api.createOrder)).toHaveBeenCalledWith(
      expect.objectContaining({
        telegramId: "777000111",
        idempotencyKey: expect.any(String),
        deliveryMethod: "PICKUP",
        customerName: "Ana Perez",
        customerPhone: "+57 300 123 4567",
        paymentMethodCode: "cash",
        acceptDataConsent: true,
      }),
    );

    const edits = calls.filter((call) => call.method === "editMessageText");
    expect(textOf(edits.at(-1))).toContain("PED-0001");
  });

  it("permite editar los datos precargados antes de confirmar el pedido", async () => {
    const api = makeApi();
    const cart = sampleCart();
    vi.mocked(api.previewOrder).mockResolvedValue({
      customer: {
        name: "Ana Perez",
        phone: "+57 300 123 4567",
        deliveryAddress: null,
        deliveryCity: null,
        dataConsentAcceptedAt: "2026-12-09T15:00:00.000Z",
      },
      deliveryMethod: "PICKUP",
      items: cart.items.map((item) => ({ ...item, sellable: true, available: true })),
      unavailable: [],
      subtotalCents: cart.subtotalCents,
      discountCents: 0,
      deliveryFeeCents: cart.deliveryFeeCents ?? 0,
      totalCents: cart.totalCents ?? cart.subtotalCents,
      canConfirm: true,
    });
    const { bot } = setup(makeCatalog(), api);

    await bot.handleUpdate(makeCallbackUpdate("checkout:start", 50));
    await bot.handleUpdate(makeCallbackUpdate("checkout:method:PICKUP", 51));

    const summary = calls.filter((call) => call.method === "editMessageText").at(-1);
    expect(textOf(summary)).toContain("Ana Perez");
    expect(JSON.stringify(summary?.payload.reply_markup)).toContain("checkout:edit");

    await bot.handleUpdate(makeCallbackUpdate("checkout:edit", 52));
    expect(textOf(calls.filter((call) => call.method === "editMessageText").at(-1))).toContain(
      "nombre completo",
    );

    await bot.handleUpdate(makeTextUpdate("Luis Gomez", 53));
    await bot.handleUpdate(makeTextUpdate("+57 311 555 0000", 54));

    const updatedSummary = calls
      .filter((call) => call.method === "sendMessage" || call.method === "editMessageText")
      .at(-1);
    expect(textOf(updatedSummary)).toContain("Luis Gomez");
    expect(textOf(updatedSummary)).toContain("+57 311 555 0000");

    await bot.handleUpdate(makeCallbackUpdate("checkout:confirm", 55));

    expect(vi.mocked(api.saveConsent)).not.toHaveBeenCalled();
    expect(vi.mocked(api.createOrder)).toHaveBeenCalledWith(
      expect.objectContaining({
        customerName: "Luis Gomez",
        customerPhone: "+57 311 555 0000",
        acceptDataConsent: true,
      }),
    );
  });

  it("lista y abre los pedidos del cliente", async () => {
    const { bot, api } = setup();

    await bot.handleUpdate(makeCallbackUpdate("menu:orders", 30));
    await bot.handleUpdate(makeCallbackUpdate("order:2:ord_001", 31));

    expect(vi.mocked(api.listOrders)).toHaveBeenCalledWith("777000111", 1);
    expect(vi.mocked(api.getOrder)).toHaveBeenCalledWith("777000111", "ord_001");

    const edits = calls.filter((call) => call.method === "editMessageText");
    expect(textOf(edits.at(-1))).toContain("PED-0001");
    expect(textOf(edits.at(-1))).toContain("Chocolate");
  });

  it("responde Pedido no encontrado al abrir o cancelar un pedido ajeno", async () => {
    const api = makeApi();
    const notFound = () => new ApiError("Pedido no encontrado", "NOT_FOUND", 404);
    vi.mocked(api.getOrder).mockRejectedValueOnce(notFound()).mockRejectedValueOnce(notFound());
    vi.mocked(api.cancelOrder).mockRejectedValueOnce(notFound());
    const { bot } = setup(makeCatalog(), api);

    await bot.handleUpdate(makeCallbackUpdate("order:1:ord_ajeno", 34));
    expect(vi.mocked(api.getOrder)).toHaveBeenNthCalledWith(1, "777000111", "ord_ajeno");
    expect(textOf(calls.filter((call) => call.method === "editMessageText").at(-1))).toBe(
      "Pedido no encontrado",
    );

    await bot.handleUpdate(makeCallbackUpdate("order:cancel:1:ord_ajeno", 35));
    expect(vi.mocked(api.getOrder)).toHaveBeenNthCalledWith(2, "777000111", "ord_ajeno");
    expect(textOf(calls.filter((call) => call.method === "editMessageText").at(-1))).toBe(
      "Pedido no encontrado",
    );

    await bot.handleUpdate(makeCallbackUpdate("order:cancel:yes:1:ord_ajeno", 36));
    expect(vi.mocked(api.cancelOrder)).toHaveBeenCalledWith("777000111", "ord_ajeno");
    expect(textOf(calls.filter((call) => call.method === "editMessageText").at(-1))).toBe(
      "Pedido no encontrado",
    );
  });

  it("permite al cliente cancelar un pedido pendiente con confirmacion", async () => {
    const api = makeApi();
    vi.mocked(api.cancelOrder).mockResolvedValue({
      order: { ...sampleOrder(), status: "CANCELLED" },
      changed: true,
    });
    const { bot } = setup(makeCatalog(), api);

    await bot.handleUpdate(makeCallbackUpdate("order:cancel:1:ord_001", 32));
    const prompt = calls.filter((call) => call.method === "editMessageText").at(-1);
    expect(textOf(prompt)).toContain("Cancelar el pedido");
    expect(JSON.stringify(prompt?.payload.reply_markup)).toContain("order:cancel:yes:1:ord_001");

    await bot.handleUpdate(makeCallbackUpdate("order:cancel:yes:1:ord_001", 33));

    expect(vi.mocked(api.cancelOrder)).toHaveBeenCalledWith("777000111", "ord_001");
    const edits = calls.filter((call) => call.method === "editMessageText");
    expect(textOf(edits.at(-1))).toContain("Estado: <b>Cancelado</b>");
  });

  it("marca el pedido listo desde el boton del equipo y avisa al cliente", async () => {
    const api = makeApi();
    const readyOrder: Order = {
      ...sampleOrder(),
      status: "READY",
      dailyNumber: 1,
      customer: {
        id: "cus_001",
        telegramId: "777000111",
        name: "Ana Perez",
        phone: "+57 300 123 4567",
        telegramUsername: "ana_test",
      },
    };
    vi.mocked(api.markOrderReady).mockResolvedValue({
      order: readyOrder,
      alreadyReady: false,
    });
    const { bot } = setup(makeCatalog(), api);

    await bot.handleUpdate(makeCallbackUpdate("admin:ready:ord_001", 40));

    expect(vi.mocked(api.markOrderReady)).toHaveBeenCalledWith("ord_001", {
      notifyCustomer: false,
    });
    const customerMessage = calls.find(
      (call) => call.method === "sendMessage" && call.payload.chat_id === "777000111",
    );
    expect(textOf(customerMessage)).toContain("Tu pedido esta listo");
    expect(textOf(customerMessage)).toContain("#01");
    expect(calls.some((call) => call.method === "editMessageReplyMarkup")).toBe(true);
  });

  it("actualiza el estado del pedido desde el boton del equipo", async () => {
    const api = makeApi();
    const confirmedOrder: Order = {
      ...sampleOrder(),
      status: "CONFIRMED",
      dailyNumber: 1,
    };
    vi.mocked(api.updateOrderStatus).mockResolvedValue({
      order: confirmedOrder,
      changed: true,
    });
    const { bot } = setup(makeCatalog(), api);

    await bot.handleUpdate(makeCallbackUpdate("as:ord_001:c", 41));

    expect(vi.mocked(api.updateOrderStatus)).toHaveBeenCalledWith(
      "ord_001",
      "CONFIRMED",
      expect.objectContaining({ actorTelegramId: "777000111" }),
    );
    const edits = calls.filter((call) => call.method === "editMessageText");
    expect(textOf(edits.at(-1))).toContain("Aceptado");
    expect(JSON.stringify(edits.at(-1)?.payload.reply_markup)).toContain("as:ord_001:r");
  });

  it("rechaza botones administrativos cuando no hay administradores configurados", async () => {
    const { bot, api } = setup(makeCatalog(), makeApi(), {});

    await bot.handleUpdate(makeCallbackUpdate("admin:ready:ord_001", 60));
    await bot.handleUpdate(makeCallbackUpdate("as:ord_001:c", 61));

    expect(vi.mocked(api.markOrderReady)).not.toHaveBeenCalled();
    expect(vi.mocked(api.updateOrderStatus)).not.toHaveBeenCalled();
    expect(
      calls
        .filter((call) => call.method === "answerCallbackQuery")
        .map((call) => call.payload.text),
    ).toEqual(["No autorizado", "No autorizado"]);
    expect(calls.some((call) => call.method === "sendMessage")).toBe(false);
  });

  it("rechaza en grupos a miembros que no estan en la lista de administradores", async () => {
    const api = makeApi();
    const { bot } = setup(makeCatalog(), api, {
      adminChatIds: ["-100123"],
      adminUserIds: ["555000111"],
    });

    await bot.handleUpdate(
      makeCallbackUpdate("admin:ready:ord_001", 70, "text", {
        chat: { id: -100123, type: "supergroup" },
      }),
    );
    expect(vi.mocked(api.markOrderReady)).not.toHaveBeenCalled();
    expect(findCall("answerCallbackQuery")?.payload.text).toBe("No autorizado");

    await bot.handleUpdate(
      makeCallbackUpdate("admin:ready:ord_001", 71, "text", {
        chat: { id: -100123, type: "supergroup" },
        from: { id: 555000111, username: "admin_grupo" },
      }),
    );
    expect(vi.mocked(api.markOrderReady)).toHaveBeenCalledWith("ord_001", {
      notifyCustomer: false,
    });
  });
});
