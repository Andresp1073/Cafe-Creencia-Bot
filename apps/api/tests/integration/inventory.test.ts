import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";
import { authHeadersFor, createTestUser, resetDatabase } from "../helpers/db.js";

const app = createApp();
const SECRET = "test-bot-service-secret";
const TELEGRAM_ID = "987654321";

const bot = (method: "get" | "post", url: string) =>
  request(app)[method](url).set("x-bot-service-secret", SECRET);

const seedRefs = async () => {
  const suffix = randomUUID().slice(0, 8);
  const product = await prisma.product.create({ data: { name: `Cafe inventario ${suffix}` } });
  const flavor = await prisma.flavor.create({ data: { name: `Clasico ${suffix}` } });
  const presentation = await prisma.presentation.create({
    data: { name: `500 g ${suffix}`, weightGrams: 500 },
  });
  return { product, flavor, presentation };
};

describe("inventario", () => {
  let authorization: Record<string, string>;
  let admin: { id: string; name: string };

  beforeEach(async () => {
    await resetDatabase();
    const { user } = await createTestUser({ role: "ADMIN" });
    admin = { id: user.id, name: user.name };
    authorization = await authHeadersFor(user);
  });

  const createVariant = async (stock?: number | null) => {
    const { product, flavor, presentation } = await seedRefs();
    const response = await request(app)
      .post("/api/v1/admin/variants")
      .set(authorization)
      .send({
        productId: product.id,
        flavorId: flavor.id,
        presentationId: presentation.id,
        priceCents: 2500,
        ...(stock !== undefined ? { stock } : {}),
      });
    expect(response.status).toBe(201);
    return response.body.data as { id: string; stock: number | null };
  };

  const identifyCustomer = () =>
    bot("post", "/api/v1/bot/customers/identify").send({
      telegramId: TELEGRAM_ID,
      telegramUsername: "@cliente",
      displayName: "Cliente Inventario",
    });

  const addToCart = (variantId: string, quantity: number) =>
    bot("post", "/api/v1/bot/cart/items").send({ telegramId: TELEGRAM_ID, variantId, quantity });

  const createOrder = () =>
    bot("post", "/api/v1/bot/orders").send({
      telegramId: TELEGRAM_ID,
      idempotencyKey: randomUUID(),
      deliveryMethod: "PICKUP",
      customerName: "Cliente Inventario",
      customerPhone: "3001234567",
      acceptDataConsent: true,
    });

  const changeStatus = (orderId: string, status: string, reason?: string) =>
    request(app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set(authorization)
      .send({ status, ...(reason ? { reason } : {}) });

  it("registra stock inicial y movimientos manuales con filtros y permisos", async () => {
    const variant = await createVariant(5);

    const initial = await prisma.stockMovement.findMany({ where: { variantId: variant.id } });
    expect(initial).toHaveLength(1);
    expect(initial[0]).toMatchObject({
      type: "INITIAL",
      quantity: 5,
      previousStock: null,
      newStock: 5,
      createdByUserId: admin.id,
      createdByName: admin.name,
    });

    const restock = await request(app)
      .post("/api/v1/admin/inventory/movements")
      .set(authorization)
      .send({ type: "RESTOCK", variantId: variant.id, quantity: 3, reason: "Compra proveedor" });
    expect(restock.status).toBe(201);
    expect(restock.body.data.variant.stock).toBe(8);
    expect(restock.body.data.movement).toMatchObject({
      type: "RESTOCK",
      quantity: 3,
      previousStock: 5,
      newStock: 8,
      reason: "Compra proveedor",
    });

    const adjustment = await request(app)
      .post("/api/v1/admin/inventory/movements")
      .set(authorization)
      .send({ type: "ADJUSTMENT", variantId: variant.id, newStock: 2, reason: "Conteo fisico" });
    expect(adjustment.status).toBe(201);
    expect(adjustment.body.data.variant.stock).toBe(2);
    expect(adjustment.body.data.movement).toMatchObject({
      type: "ADJUSTMENT",
      quantity: -6,
      previousStock: 8,
      newStock: 2,
    });

    const sameStock = await request(app)
      .post("/api/v1/admin/inventory/movements")
      .set(authorization)
      .send({ type: "ADJUSTMENT", variantId: variant.id, newStock: 2, reason: "Sin cambios" });
    expect(sameStock.status).toBe(400);
    expect(sameStock.body.error.code).toBe("BAD_REQUEST");

    const invalidQuantity = await request(app)
      .post("/api/v1/admin/inventory/movements")
      .set(authorization)
      .send({ type: "RESTOCK", variantId: variant.id, quantity: 0 });
    expect(invalidQuantity.status).toBe(400);
    expect(invalidQuantity.body.error.code).toBe("VALIDATION_ERROR");

    const untracked = await createVariant();
    expect(await prisma.stockMovement.count({ where: { variantId: untracked.id } })).toBe(0);
    const untrackedMovement = await request(app)
      .post("/api/v1/admin/inventory/movements")
      .set(authorization)
      .send({ type: "RESTOCK", variantId: untracked.id, quantity: 1 });
    expect(untrackedMovement.status).toBe(400);
    expect(untrackedMovement.body.error.code).toBe("BAD_REQUEST");

    const missing = await request(app)
      .post("/api/v1/admin/inventory/movements")
      .set(authorization)
      .send({ type: "RESTOCK", variantId: "no-existe", quantity: 1 });
    expect(missing.status).toBe(404);

    const page = await request(app)
      .get(`/api/v1/admin/inventory/movements?variantId=${variant.id}&limit=2`)
      .set(authorization);
    expect(page.status).toBe(200);
    expect(page.body.data).toHaveLength(2);
    expect(page.body.meta).toMatchObject({ total: 3, totalPages: 2, page: 1, limit: 2 });

    const filtered = await request(app)
      .get(`/api/v1/admin/inventory/movements?variantId=${variant.id}&type=RESTOCK`)
      .set(authorization);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].type).toBe("RESTOCK");

    const unauthorized = await request(app).get("/api/v1/admin/inventory/movements");
    expect(unauthorized.status).toBe(401);
  });

  it("registra ajustes cuando se edita el stock de una variante", async () => {
    const variant = await createVariant(4);

    const increased = await request(app)
      .patch(`/api/v1/admin/variants/${variant.id}`)
      .set(authorization)
      .send({ stock: 7 });
    expect(increased.status).toBe(200);
    expect(increased.body.data.stock).toBe(7);

    const unchanged = await request(app)
      .patch(`/api/v1/admin/variants/${variant.id}`)
      .set(authorization)
      .send({ stock: 7 });
    expect(unchanged.status).toBe(200);
    expect(await prisma.stockMovement.count({ where: { variantId: variant.id } })).toBe(2);

    const disabled = await request(app)
      .patch(`/api/v1/admin/variants/${variant.id}`)
      .set(authorization)
      .send({ stock: null });
    expect(disabled.status).toBe(200);
    expect(disabled.body.data.stock).toBeNull();

    const enabled = await request(app)
      .patch(`/api/v1/admin/variants/${variant.id}`)
      .set(authorization)
      .send({ stock: 3 });
    expect(enabled.status).toBe(200);

    const movements = await prisma.stockMovement.findMany({
      where: { variantId: variant.id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    expect(movements).toHaveLength(4);
    expect(movements.map((movement) => movement.type)).toEqual([
      "INITIAL",
      "ADJUSTMENT",
      "ADJUSTMENT",
      "INITIAL",
    ]);
    expect(movements[1]).toMatchObject({
      quantity: 3,
      previousStock: 4,
      newStock: 7,
      createdByUserId: admin.id,
      createdByName: admin.name,
    });
    expect(movements[2]).toMatchObject({
      quantity: -7,
      previousStock: 7,
      newStock: null,
    });
    expect(movements[3]).toMatchObject({
      quantity: 3,
      previousStock: null,
      newStock: 3,
    });
  });

  it("descuenta stock al crear un pedido y lo restaura una sola vez al cancelar", async () => {
    await identifyCustomer();
    const variant = await createVariant(5);
    await addToCart(variant.id, 2);

    const created = await createOrder();
    expect(created.status).toBe(201);
    const orderId = created.body.data.id as string;
    const orderNumber = created.body.data.orderNumber as string;

    const afterOrder = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
    expect(afterOrder.stock).toBe(3);

    const orderMovement = await prisma.stockMovement.findFirstOrThrow({
      where: { orderId, type: "ORDER" },
    });
    expect(orderMovement).toMatchObject({
      variantId: variant.id,
      type: "ORDER",
      quantity: -2,
      previousStock: 5,
      newStock: 3,
      reason: `Venta en pedido ${orderNumber}`,
      createdByUserId: null,
      createdByName: "Sistema (bot)",
    });
    expect(orderMovement.orderItemId).toBeTruthy();

    const cancelled = await changeStatus(orderId, "CANCELLED", "Cliente desistio");
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("CANCELLED");

    const afterCancel = await prisma.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
    });
    expect(afterCancel.stock).toBe(5);

    const cancelMovements = await prisma.stockMovement.findMany({
      where: { orderId, type: "ORDER_CANCEL" },
    });
    expect(cancelMovements).toHaveLength(1);
    expect(cancelMovements[0]).toMatchObject({
      variantId: variant.id,
      orderItemId: orderMovement.orderItemId,
      type: "ORDER_CANCEL",
      quantity: 2,
      previousStock: 3,
      newStock: 5,
      reason: "Pedido cancelado: Cliente desistio",
      createdByUserId: admin.id,
      createdByName: admin.name,
    });

    const repeated = await changeStatus(orderId, "CANCELLED");
    expect(repeated.status).toBe(200);
    expect(repeated.body.meta.changed).toBe(false);
    expect(await prisma.stockMovement.count({ where: { orderId, type: "ORDER_CANCEL" } })).toBe(1);
    expect(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
    ).toBe(5);
  });

  it("no restaura stock al entregar y lo restaura al rechazar", async () => {
    await identifyCustomer();
    const variant = await createVariant(4);

    await addToCart(variant.id, 1);
    const first = await createOrder();
    expect(first.status).toBe(201);
    const firstId = first.body.data.id as string;

    expect((await changeStatus(firstId, "CONFIRMED")).status).toBe(200);
    expect((await changeStatus(firstId, "READY")).status).toBe(200);
    expect((await changeStatus(firstId, "DELIVERED")).status).toBe(200);

    expect(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
    ).toBe(3);
    expect(
      await prisma.stockMovement.count({ where: { orderId: firstId, type: "ORDER_CANCEL" } }),
    ).toBe(0);

    await addToCart(variant.id, 2);
    const second = await createOrder();
    expect(second.status).toBe(201);
    const secondId = second.body.data.id as string;
    expect(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
    ).toBe(1);

    const rejected = await changeStatus(secondId, "REJECTED", "Sin disponibilidad");
    expect(rejected.status).toBe(200);
    expect(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
    ).toBe(3);

    const rejectMovement = await prisma.stockMovement.findFirstOrThrow({
      where: { orderId: secondId, type: "ORDER_CANCEL" },
    });
    expect(rejectMovement).toMatchObject({
      quantity: 2,
      previousStock: 1,
      newStock: 3,
      reason: "Pedido rechazado: Sin disponibilidad",
      createdByUserId: admin.id,
    });
  });

  it("restaura stock cuando el cliente cancela su propio pedido", async () => {
    await identifyCustomer();
    const variant = await createVariant(3);
    await addToCart(variant.id, 2);
    const created = await createOrder();
    expect(created.status).toBe(201);
    const orderId = created.body.data.id as string;

    const cancelled = await bot("post", `/api/v1/bot/orders/${orderId}/cancel`).send({
      telegramId: TELEGRAM_ID,
      reason: "Cambio de opinion",
    });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.meta.changed).toBe(true);
    expect(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
    ).toBe(3);

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { orderId, type: "ORDER_CANCEL" },
    });
    expect(movement).toMatchObject({
      quantity: 2,
      previousStock: 1,
      newStock: 3,
      reason: "Cancelacion del cliente: Cambio de opinion",
      createdByUserId: null,
      createdByName: "Cliente Inventario",
    });
  });
});
