import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";
import { resetDatabase } from "../helpers/db.js";

const app = createApp();
const SECRET = "test-bot-service-secret";
const TELEGRAM_ID = "123456789";

const bot = (method: "get" | "post" | "delete", url: string) =>
  request(app)[method](url).set("x-bot-service-secret", SECRET);

const seedVariant = async (stock: number | null = 10, priceCents = 1850) => {
  const product = await prisma.product.create({
    data: { name: "Cafe de origen" },
  });
  const flavor = await prisma.flavor.create({ data: { name: "Clasico" } });
  const presentation = await prisma.presentation.create({
    data: { name: "250 g", weightGrams: 250 },
  });
  const variant = await prisma.productVariant.create({
    data: {
      productId: product.id,
      flavorId: flavor.id,
      presentationId: presentation.id,
      priceCents,
      stock,
    },
  });

  return { product, flavor, presentation, variant };
};

const identifyTelegram = (telegramId: string, displayName = "Cliente Prueba") =>
  bot("post", "/api/v1/bot/customers/identify").send({
    telegramId,
    telegramUsername: `@cliente_${telegramId}`,
    displayName,
  });

const identify = () => identifyTelegram(TELEGRAM_ID);

const addItemFor = (telegramId: string, variantId: string, quantity = 1) =>
  bot("post", "/api/v1/bot/cart/items").send({
    telegramId,
    variantId,
    quantity,
  });

const addItem = (variantId: string, quantity = 1) => addItemFor(TELEGRAM_ID, variantId, quantity);

const orderBody = (
  idempotencyKey: string,
  telegramId = TELEGRAM_ID,
  customerName = "Cliente Prueba",
  consent: boolean | "omit" = true,
) => ({
  telegramId,
  idempotencyKey,
  deliveryMethod: "PICKUP",
  customerName,
  customerPhone: "300 123 4567",
  ...(consent === "omit" ? {} : { acceptDataConsent: consent }),
});

describe("API interna del bot", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("rechaza solicitudes sin la credencial de servicio", async () => {
    const response = await request(app)
      .post("/api/v1/bot/customers/identify")
      .send({ telegramId: TELEGRAM_ID });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("identifica al cliente de forma idempotente", async () => {
    const first = await identify();
    const second = await identify();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect(second.body.data.name).toBe("Cliente Prueba");
    expect(await prisma.customer.count({ where: { telegramId: TELEGRAM_ID } })).toBe(1);
  });

  it("gestiona el carrito con cantidades y stock", async () => {
    await identify();
    const { variant } = await seedVariant(3);

    const added = await addItem(variant.id, 2);
    expect(added.status).toBe(201);
    expect(added.body.data.itemCount).toBe(2);
    expect(added.body.data.subtotalCents).toBe(3700);

    const increased = await bot("post", `/api/v1/bot/cart/items/${variant.id}/change`).send({
      telegramId: TELEGRAM_ID,
      delta: 1,
    });
    expect(increased.status).toBe(200);
    expect(increased.body.data.items[0].quantity).toBe(3);

    const overStock = await addItem(variant.id);
    expect(overStock.status).toBe(409);
    expect(overStock.body.error.code).toBe("INSUFFICIENT_STOCK");

    const decreased = await bot("post", `/api/v1/bot/cart/items/${variant.id}/change`).send({
      telegramId: TELEGRAM_ID,
      delta: -1,
    });
    expect(decreased.body.data.items[0].quantity).toBe(2);

    const removed = await bot("delete", `/api/v1/bot/cart/items/${variant.id}`).send({
      telegramId: TELEGRAM_ID,
    });
    expect(removed.status).toBe(200);
    expect(removed.body.data.items).toHaveLength(0);
  });

  it("crea el pedido, descuenta stock y es idempotente", async () => {
    await identify();
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 2);
    const key = randomUUID();

    const created = await bot("post", "/api/v1/bot/orders").send(orderBody(key));
    expect(created.status).toBe(201);
    expect(created.body.meta.reused).toBe(false);
    expect(created.body.data.status).toBe("PENDING");
    expect(created.body.data.totalCents).toBe(3700);
    expect(created.body.data.items).toHaveLength(1);

    const stock = await prisma.productVariant.findUnique({ where: { id: variant.id } });
    expect(stock?.stock).toBe(3);
    expect(await prisma.cartItem.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(1);

    const replay = await bot("post", "/api/v1/bot/orders").send(orderBody(key));
    expect(replay.status).toBe(200);
    expect(replay.body.meta.reused).toBe(true);
    expect(replay.body.data.id).toBe(created.body.data.id);

    const stockAfterReplay = await prisma.productVariant.findUnique({ where: { id: variant.id } });
    expect(stockAfterReplay?.stock).toBe(3);
    expect(await prisma.order.count()).toBe(1);
  });

  it("asigna numeros diarios consecutivos y marca el pedido listo", async () => {
    await identify();
    const { variant } = await seedVariant(10);

    await addItem(variant.id, 1);
    const first = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    await addItem(variant.id, 1);
    const second = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));

    expect(first.status).toBe(201);
    expect(first.body.data.dailyNumber).toBe(1);
    expect(second.body.data.dailyNumber).toBe(2);
    expect(first.body.data.customer.telegramId).toBe(TELEGRAM_ID);

    const unconfirmedReady = await bot(
      "post",
      `/api/v1/bot/orders/${first.body.data.id}/ready`,
    ).send({});
    expect(unconfirmedReady.status).toBe(409);
    expect(unconfirmedReady.body.error.code).toBe("CONFLICT");

    const confirmed = await bot("post", `/api/v1/bot/orders/${first.body.data.id}/status`).send({
      status: "CONFIRMED",
    });
    expect(confirmed.status).toBe(200);

    const notificationsBeforeReady = await prisma.notification.count();
    const ready = await bot("post", `/api/v1/bot/orders/${first.body.data.id}/ready`).send({});
    expect(ready.status).toBe(200);
    expect(ready.body.data.status).toBe("READY");
    expect(ready.body.data.readyAt).toBeTruthy();
    expect(ready.body.meta.alreadyReady).toBe(false);
    expect(await prisma.notification.count()).toBe(notificationsBeforeReady + 1);

    const replay = await bot("post", `/api/v1/bot/orders/${first.body.data.id}/ready`).send({});
    expect(replay.status).toBe(200);
    expect(replay.body.data.status).toBe("READY");
    expect(replay.body.meta.alreadyReady).toBe(true);
    expect(await prisma.notification.count()).toBe(notificationsBeforeReady + 1);
  });

  it("rechaza transiciones no permitidas y no altera pedidos terminales", async () => {
    await identify();
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 1);
    const created = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    expect(created.status).toBe(201);
    const orderId = created.body.data.id as string;

    const notificationsBefore = await prisma.notification.count();
    const skippedToReady = await bot("post", `/api/v1/bot/orders/${orderId}/status`).send({
      status: "READY",
    });
    expect(skippedToReady.status).toBe(409);
    expect(skippedToReady.body.error.code).toBe("CONFLICT");

    const pendingOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(pendingOrder.status).toBe("PENDING");
    expect(pendingOrder.readyAt).toBeNull();
    expect(await prisma.notification.count()).toBe(notificationsBefore);

    const cancelled = await bot("post", `/api/v1/bot/orders/${orderId}/cancel`).send({
      telegramId: TELEGRAM_ID,
      reason: "Cambio de decision",
    });
    expect(cancelled.status).toBe(200);

    const readyCancelled = await bot("post", `/api/v1/bot/orders/${orderId}/ready`).send({});
    expect(readyCancelled.status).toBe(409);
    const reopenCancelled = await bot("post", `/api/v1/bot/orders/${orderId}/status`).send({
      status: "CONFIRMED",
    });
    expect(reopenCancelled.status).toBe(409);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe(
      "CANCELLED",
    );
  });

  it("solo permite marcar listo desde los estados previos definidos", async () => {
    await identify();
    const { variant } = await seedVariant(100);
    await addItem(variant.id, 1);
    const created = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    expect(created.status).toBe(201);
    const orderId = created.body.data.id as string;

    const cases = [
      ["PENDING", 409],
      ["CONFIRMED", 200],
      ["PROCESSING", 200],
      ["READY", 200],
      ["OUT_FOR_DELIVERY", 409],
      ["DELIVERED", 409],
      ["REJECTED", 409],
      ["CANCELLED", 409],
    ] as const;

    for (const [status, expectedStatus] of cases) {
      await prisma.order.update({
        where: { id: orderId },
        data: {
          status,
          confirmedAt: status === "PENDING" ? null : new Date(),
          readyAt: null,
        },
      });

      const response = await bot("post", `/api/v1/bot/orders/${orderId}/ready`).send({});
      expect(response.status, `READY desde ${status}`).toBe(expectedStatus);
      const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      expect(order.status, `estado final desde ${status}`).toBe(
        expectedStatus === 200 ? "READY" : status,
      );
    }
  });

  it("no permite marcar listo un pedido a domicilio en lugar de despacharlo", async () => {
    await identify();
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 1);
    const created = await bot("post", "/api/v1/bot/orders").send({
      ...orderBody(randomUUID()),
      deliveryMethod: "DELIVERY",
      deliveryAddress: "Calle 1 # 2-3",
      deliveryCity: "Bogota",
    });
    expect(created.status).toBe(201);
    const orderId = created.body.data.id as string;

    const confirmed = await bot("post", `/api/v1/bot/orders/${orderId}/status`).send({
      status: "CONFIRMED",
    });
    expect(confirmed.status).toBe(200);
    const ready = await bot("post", `/api/v1/bot/orders/${orderId}/ready`).send({});
    expect(ready.status).toBe(409);

    const outForDelivery = await bot("post", `/api/v1/bot/orders/${orderId}/status`).send({
      status: "OUT_FOR_DELIVERY",
    });
    expect(outForDelivery.status).toBe(200);
    const readyInTransit = await bot("post", `/api/v1/bot/orders/${orderId}/ready`).send({});
    expect(readyInTransit.status).toBe(409);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe(
      "OUT_FOR_DELIVERY",
    );
  });

  it("resuelve de forma atomica una carrera entre marcar listo y cancelar", async () => {
    await identify();
    const { variant } = await seedVariant(10);
    await addItem(variant.id, 1);
    const created = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    expect(created.status).toBe(201);
    const orderId = created.body.data.id as string;

    const confirmed = await bot("post", `/api/v1/bot/orders/${orderId}/status`).send({
      status: "CONFIRMED",
    });
    expect(confirmed.status).toBe(200);
    const notificationsBeforeRace = await prisma.notification.count();

    const [readyResponse, cancelResponse] = await Promise.all([
      bot("post", `/api/v1/bot/orders/${orderId}/ready`).send({}),
      bot("post", `/api/v1/bot/orders/${orderId}/status`).send({
        status: "CANCELLED",
        reason: "Agotado durante la preparacion",
      }),
    ]);

    expect([readyResponse.status, cancelResponse.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const finalOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(["READY", "CANCELLED"]).toContain(finalOrder.status);
    const stock = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
    expect(stock.stock).toBe(finalOrder.status === "CANCELLED" ? 10 : 9);
    expect(await prisma.notification.count()).toBe(notificationsBeforeRace + 1);
  });

  it("exige consentimiento explicito antes de crear el pedido", async () => {
    await identify();
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 1);

    const withoutConsent = await bot("post", "/api/v1/bot/orders").send(
      orderBody(randomUUID(), TELEGRAM_ID, "Cliente Prueba", "omit"),
    );
    expect(withoutConsent.status).toBe(400);
    expect(withoutConsent.body.error.code).toBe("BAD_REQUEST");

    const explicitRejection = await bot("post", "/api/v1/bot/orders").send(
      orderBody(randomUUID(), TELEGRAM_ID, "Cliente Prueba", false),
    );
    expect(explicitRejection.status).toBe(400);
    expect(explicitRejection.body.error.code).toBe("BAD_REQUEST");

    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(0);
    expect(await prisma.cartItem.count()).toBe(1);
    expect(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
    ).toBe(5);
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { telegramId: TELEGRAM_ID },
    });
    expect(customer.dataConsentAcceptedAt).toBeNull();
    expect(customer.dataConsentSource).toBeNull();
    expect(customer.dataConsentVersion).toBeNull();
  });

  it("registra fecha, fuente y version del consentimiento al crear el pedido", async () => {
    await identify();
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 1);

    const created = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    expect(created.status).toBe(201);

    const customer = await prisma.customer.findUniqueOrThrow({
      where: { telegramId: TELEGRAM_ID },
    });
    expect(customer.dataConsentAcceptedAt).toBeInstanceOf(Date);
    expect(customer.dataConsentSource).toBe("telegram_bot_checkout");
    expect(customer.dataConsentVersion).toBe("2026-12");
  });

  it("permite comprar con consentimiento previo sin sobrescribirlo", async () => {
    const identified = await identify();
    const previousAcceptedAt = new Date("2025-01-02T03:04:05.000Z");
    await prisma.customer.update({
      where: { id: identified.body.data.id },
      data: {
        dataConsentAcceptedAt: previousAcceptedAt,
        dataConsentSource: "formulario_fisico",
        dataConsentVersion: "v1",
      },
    });
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 1);

    const created = await bot("post", "/api/v1/bot/orders").send(
      orderBody(randomUUID(), TELEGRAM_ID, "Cliente Prueba", "omit"),
    );
    expect(created.status).toBe(201);

    const customer = await prisma.customer.findUniqueOrThrow({
      where: { telegramId: TELEGRAM_ID },
    });
    expect(customer.dataConsentAcceptedAt?.toISOString()).toBe(previousAcceptedAt.toISOString());
    expect(customer.dataConsentSource).toBe("formulario_fisico");
    expect(customer.dataConsentVersion).toBe("v1");
  });

  it("solo guarda consentimiento en su endpoint con aceptacion explicita", async () => {
    await identify();

    const rejected = await bot("post", "/api/v1/bot/customers/consent").send({
      telegramId: TELEGRAM_ID,
      accepted: false,
    });
    expect(rejected.status).toBe(400);
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { telegramId: TELEGRAM_ID } }))
        .dataConsentAcceptedAt,
    ).toBeNull();

    const accepted = await bot("post", "/api/v1/bot/customers/consent").send({
      telegramId: TELEGRAM_ID,
      accepted: true,
      source: "telegram_bot_checkout",
    });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.dataConsentAcceptedAt).toBeTruthy();
    expect(accepted.body.data.dataConsentSource).toBe("telegram_bot_checkout");
    expect(accepted.body.data.dataConsentVersion).toBe("2026-12");
  });

  it("no crea el pedido si el stock cambio antes de confirmar", async () => {
    await identify();
    const { variant } = await seedVariant(2);
    await addItem(variant.id, 2);
    await prisma.productVariant.update({ where: { id: variant.id }, data: { stock: 1 } });

    const response = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
    expect(await prisma.cartItem.count()).toBe(1);
    expect(await prisma.stockMovement.count()).toBe(0);
  });

  it("no crea el pedido si una variante del carrito fue pausada", async () => {
    await identify();
    const { variant } = await seedVariant(5);
    await addItem(variant.id, 2);
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: { isAvailable: false },
    });

    const preview = await bot(
      "get",
      `/api/v1/bot/orders/preview?telegramId=${TELEGRAM_ID}&deliveryMethod=PICKUP`,
    );
    expect(preview.status).toBe(200);
    expect(preview.body.data.canConfirm).toBe(false);
    expect(preview.body.data.unavailable).toHaveLength(1);

    const response = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(0);
    expect((await prisma.productVariant.findUnique({ where: { id: variant.id } }))?.stock).toBe(5);
  });

  it("cobra envio configurado y exige direccion para domicilio", async () => {
    await identify();
    const { variant } = await seedVariant();
    await addItem(variant.id, 1);

    const missingAddress = await bot("post", "/api/v1/bot/orders").send({
      ...orderBody(randomUUID()),
      deliveryMethod: "DELIVERY",
    });
    expect(missingAddress.status).toBe(400);

    const withAddress = await bot("post", "/api/v1/bot/orders").send({
      ...orderBody(randomUUID()),
      deliveryMethod: "DELIVERY",
      deliveryAddress: "Calle 1 # 2-3",
      deliveryCity: "Bogota",
    });
    expect(withAddress.status).toBe(201);
    expect(withAddress.body.data.deliveryFeeCents).toBe(5000);
    expect(withAddress.body.data.totalCents).toBe(6850);
  });

  it("reclama y completa notificaciones sin duplicarlas", async () => {
    await identify();
    const { variant } = await seedVariant();
    await addItem(variant.id, 1);
    await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));

    const claim = await bot("post", "/api/v1/bot/notifications/claim").send({});
    expect(claim.status).toBe(200);
    expect(claim.body.data.status).toBe("PROCESSING");
    expect(claim.body.data.attempts).toBe(1);

    const secondClaim = await bot("post", "/api/v1/bot/notifications/claim").send({});
    expect(secondClaim.body.data).toBeNull();

    const completed = await bot("post", `/api/v1/bot/notifications/${claim.body.data.id}`).send({
      status: "SENT",
    });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe("SENT");
    expect(completed.body.data.sentAt).toBeTruthy();
  });

  it("solo permite consultar pedidos propios", async () => {
    await identify();
    const { variant } = await seedVariant();
    await addItem(variant.id, 1);
    const created = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    const orderId = created.body.data.id;

    const own = await bot("get", `/api/v1/bot/orders/${orderId}?telegramId=${TELEGRAM_ID}`);
    expect(own.status).toBe(200);

    const other = await bot("get", `/api/v1/bot/orders/${orderId}?telegramId=987654321`);
    expect(other.status).toBe(404);
  });

  it("aisla listado y detalle entre clientes de Telegram con el mismo telefono", async () => {
    const otherTelegramId = "987654321";
    const firstCustomer = await identify();
    const otherCustomer = await identifyTelegram(otherTelegramId, "Cliente B");
    expect(firstCustomer.status).toBe(200);
    expect(otherCustomer.status).toBe(200);
    expect(otherCustomer.body.data.id).not.toBe(firstCustomer.body.data.id);

    const { variant } = await seedVariant(10);
    await addItemFor(TELEGRAM_ID, variant.id, 1);
    await addItemFor(otherTelegramId, variant.id, 1);

    const firstOrder = await bot("post", "/api/v1/bot/orders").send(orderBody(randomUUID()));
    const otherOrder = await bot("post", "/api/v1/bot/orders").send(
      orderBody(randomUUID(), otherTelegramId, "Cliente B"),
    );
    expect(firstOrder.status).toBe(201);
    expect(otherOrder.status).toBe(201);

    const [customerA, customerB] = await Promise.all([
      prisma.customer.findUniqueOrThrow({ where: { id: firstCustomer.body.data.id } }),
      prisma.customer.findUniqueOrThrow({ where: { id: otherCustomer.body.data.id } }),
    ]);
    expect(customerA.phone).toBe("300 123 4567");
    expect(customerB.phone).toBe(customerA.phone);
    expect(customerB.id).not.toBe(customerA.id);

    const listA = await bot("get", `/api/v1/bot/orders?telegramId=${TELEGRAM_ID}`);
    expect(listA.status).toBe(200);
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.data[0].id).toBe(firstOrder.body.data.id);
    expect(listA.body.meta.total).toBe(1);

    const listB = await bot("get", `/api/v1/bot/orders?telegramId=${otherTelegramId}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(1);
    expect(listB.body.data[0].id).toBe(otherOrder.body.data.id);

    const foreignDetail = await bot(
      "get",
      `/api/v1/bot/orders/${otherOrder.body.data.id}?telegramId=${TELEGRAM_ID}`,
    );
    expect(foreignDetail.status).toBe(404);
    expect(foreignDetail.body.error.code).toBe("NOT_FOUND");
    expect(foreignDetail.body.error.message).toBe("Pedido no encontrado");
    expect(foreignDetail.body.data).toBeUndefined();

    const foreignCancel = await bot(
      "post",
      `/api/v1/bot/orders/${otherOrder.body.data.id}/cancel`,
    ).send({ telegramId: TELEGRAM_ID });
    expect(foreignCancel.status).toBe(404);
    expect(foreignCancel.body.error.message).toBe("Pedido no encontrado");

    const ownDetail = await bot(
      "get",
      `/api/v1/bot/orders/${otherOrder.body.data.id}?telegramId=${otherTelegramId}`,
    );
    expect(ownDetail.status).toBe(200);
    expect(ownDetail.body.data.id).toBe(otherOrder.body.data.id);
  });
});
