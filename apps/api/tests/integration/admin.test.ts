import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";
import { authHeadersFor, createTestUser, resetDatabase } from "../helpers/db.js";

const app = createApp();

describe("administracion", () => {
  let authorization: Record<string, string>;

  beforeEach(async () => {
    await resetDatabase();
    const { user } = await createTestUser({ role: "ADMIN" });
    authorization = await authHeadersFor(user);
  });

  it("crea, actualiza el estado y consulta un producto", async () => {
    const created = await request(app)
      .post("/api/v1/admin/products")
      .set(authorization)
      .send({ name: "Cafe especial", description: "Edicion limitada" });

    expect(created.status).toBe(201);
    const productId = created.body.data.id as string;

    const deactivated = await request(app)
      .patch(`/api/v1/admin/products/${productId}/status`)
      .set(authorization)
      .send({ isActive: false });

    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data.isActive).toBe(false);

    const adminDetail = await request(app)
      .get(`/api/v1/admin/products/${productId}`)
      .set(authorization);
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.data.isActive).toBe(false);

    const publicDetail = await request(app).get(`/api/v1/catalog/products/${productId}`);
    expect(publicDetail.status).toBe(404);
  });

  it("actualiza un producto existente y responde 404 si no existe", async () => {
    const created = await request(app)
      .post("/api/v1/admin/products")
      .set(authorization)
      .send({ name: "Nombre original" });

    const updated = await request(app)
      .patch(`/api/v1/admin/products/${created.body.data.id}`)
      .set(authorization)
      .send({ name: "Nombre nuevo" });

    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Nombre nuevo");

    const missing = await request(app)
      .patch("/api/v1/admin/products/no-existe")
      .set(authorization)
      .send({ name: "Otro nombre" });
    expect(missing.status).toBe(404);
  });

  it("crea variantes validando las referencias", async () => {
    const product = await prisma.product.create({ data: { name: "Cafe" } });
    const flavor = await prisma.flavor.create({ data: { name: "Vainilla" } });
    const presentation = await prisma.presentation.create({
      data: { name: "500 g", weightGrams: 500 },
    });

    const created = await request(app).post("/api/v1/admin/variants").set(authorization).send({
      productId: product.id,
      flavorId: flavor.id,
      presentationId: presentation.id,
      priceCents: 2500,
      stock: 5,
    });

    expect(created.status).toBe(201);
    expect(created.body.data.priceCents).toBe(2500);
    expect(created.body.data.flavor.name).toBe("Vainilla");

    const invalid = await request(app).post("/api/v1/admin/variants").set(authorization).send({
      productId: product.id,
      flavorId: "no-existe",
      presentationId: presentation.id,
      priceCents: 1000,
    });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("BAD_REQUEST");
  });

  it("lista clientes y pedidos con sus detalles", async () => {
    const customer = await prisma.customer.create({
      data: { name: "Cliente Prueba", phone: "+5215500000000", email: "cliente@test.local" },
    });

    const order = await prisma.order.create({
      data: {
        orderNumber: "CC-20260101-ABCDEF12",
        customerId: customer.id,
        status: "PENDING",
        deliveryMethod: "DELIVERY",
        subtotalCents: 2500,
        totalCents: 2500,
        deliveryName: "Cliente Prueba",
        items: {
          create: {
            productName: "Cafe",
            flavorName: "Clasico",
            presentationName: "250 g",
            unitPriceCents: 2500,
            quantity: 1,
            lineTotalCents: 2500,
          },
        },
      },
    });

    const customers = await request(app)
      .get("/api/v1/admin/customers?q=Cliente")
      .set(authorization);

    expect(customers.status).toBe(200);
    expect(customers.body.data).toHaveLength(1);
    expect(customers.body.meta.total).toBe(1);

    const customerDetail = await request(app)
      .get(`/api/v1/admin/customers/${customer.id}`)
      .set(authorization);
    expect(customerDetail.status).toBe(200);
    expect(customerDetail.body.data.orders).toHaveLength(1);

    const orders = await request(app).get("/api/v1/admin/orders?status=PENDING").set(authorization);
    expect(orders.status).toBe(200);
    expect(orders.body.data[0].id).toBe(order.id);
    expect(orders.body.data[0].customer.name).toBe("Cliente Prueba");

    const orderDetail = await request(app)
      .get(`/api/v1/admin/orders/${order.id}`)
      .set(authorization);
    expect(orderDetail.status).toBe(200);
    expect(orderDetail.body.data.items).toHaveLength(1);
    expect(orderDetail.body.data.items[0].lineTotalCents).toBe(2500);
  });

  it("cambia el estado de un pedido, valida transiciones y registra notificacion", async () => {
    const customer = await prisma.customer.create({
      data: {
        name: "Cliente Pedido",
        phone: "+5215500000000",
        telegramId: "123456789",
      },
    });
    const order = await prisma.order.create({
      data: {
        orderNumber: "CC-20260101-STATUS01",
        customerId: customer.id,
        status: "PENDING",
        deliveryMethod: "PICKUP",
        subtotalCents: 2500,
        totalCents: 2500,
        deliveryName: customer.name,
        items: {
          create: {
            productName: "Cafe",
            flavorName: "Clasico",
            presentationName: "250 g",
            unitPriceCents: 2500,
            quantity: 1,
            lineTotalCents: 2500,
          },
        },
      },
    });

    const confirmed = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(authorization)
      .send({ status: "CONFIRMED" });

    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe("CONFIRMED");
    expect(confirmed.body.meta.changed).toBe(true);
    expect(confirmed.body.data.items).toHaveLength(1);
    expect(confirmed.body.data.notifications).toHaveLength(1);

    const notifications = await prisma.notification.findMany({ where: { orderId: order.id } });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      type: "ORDER_STATUS_CHANGED",
      recipientTelegramId: "123456789",
    });
    expect(notifications[0]?.payload).toMatchObject({
      previousStatus: "PENDING",
      actorName: "Usuario de prueba",
    });

    const invalid = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(authorization)
      .send({ status: "DELIVERED" });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe("CONFLICT");

    const ready = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(authorization)
      .send({ status: "READY" });
    expect(ready.status).toBe(200);
    expect(ready.body.data.status).toBe("READY");

    const delivered = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(authorization)
      .send({ status: "DELIVERED" });
    expect(delivered.status).toBe(200);
    expect(delivered.body.data.status).toBe("DELIVERED");

    const repeated = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(authorization)
      .send({ status: "DELIVERED" });
    expect(repeated.status).toBe(200);
    expect(repeated.body.meta.changed).toBe(false);
  });

  it("hace cumplir permisos y valida el estado solicitado", async () => {
    const customer = await prisma.customer.create({
      data: { name: "Cliente Permisos", phone: "+5215500000001" },
    });
    const order = await prisma.order.create({
      data: {
        orderNumber: "CC-20260101-PERMISO1",
        customerId: customer.id,
        status: "PENDING",
        deliveryMethod: "PICKUP",
        subtotalCents: 1000,
        totalCents: 1000,
      },
    });

    const unauthorized = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set("Origin", "http://localhost:5173")
      .send({ status: "CONFIRMED" });
    expect(unauthorized.status).toBe(401);

    const invalidStatus = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(authorization)
      .send({ status: "PENDING" });
    expect(invalidStatus.status).toBe(400);
    expect(invalidStatus.body.error.code).toBe("VALIDATION_ERROR");

    const { user: staff } = await createTestUser({ role: "STAFF" });
    const staffResponse = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set(await authHeadersFor(staff))
      .send({ status: "CANCELLED", reason: "Sin stock" });
    expect(staffResponse.status).toBe(200);
    expect(staffResponse.body.data.cancelReason).toBe("Sin stock");
    expect(staffResponse.body.data.cancelledBy).toBe("ADMIN");
  });

  it("devuelve el resumen administrativo y filtra estados nuevos", async () => {
    const product = await prisma.product.create({ data: { name: "Cafe activo" } });
    await prisma.product.create({ data: { name: "Cafe inactivo", isActive: false } });
    const flavor = await prisma.flavor.create({ data: { name: "Clasico resumen" } });
    const presentation = await prisma.presentation.create({
      data: { name: "Bolsa resumen", weightGrams: 250 },
    });
    await prisma.productVariant.create({
      data: {
        productId: product.id,
        flavorId: flavor.id,
        presentationId: presentation.id,
        priceCents: 1000,
        stock: 2,
      },
    });
    await prisma.customer.create({
      data: { name: "Cliente resumen", phone: "+5215500000002" },
    });
    await prisma.order.createMany({
      data: [
        {
          orderNumber: "CC-20260101-SUM001",
          status: "PENDING",
          deliveryMethod: "PICKUP",
          subtotalCents: 1000,
          totalCents: 1000,
        },
        {
          orderNumber: "CC-20260101-SUM002",
          status: "OUT_FOR_DELIVERY",
          deliveryMethod: "DELIVERY",
          subtotalCents: 2000,
          totalCents: 2500,
        },
      ],
    });

    const summary = await request(app).get("/api/v1/admin/orders/summary").set(authorization);
    expect(summary.status).toBe(200);
    expect(summary.body.data).toMatchObject({
      totalOrders: 2,
      ordersToday: 2,
      activeProducts: 1,
      activeVariants: 1,
      lowStockVariants: 1,
      totalCustomers: 1,
    });
    expect(summary.body.data.ordersByStatus.PENDING).toBe(1);
    expect(summary.body.data.ordersByStatus.OUT_FOR_DELIVERY).toBe(1);

    const deliveryOrders = await request(app)
      .get("/api/v1/admin/orders?status=OUT_FOR_DELIVERY")
      .set(authorization);
    expect(deliveryOrders.status).toBe(200);
    expect(deliveryOrders.body.data).toHaveLength(1);
    expect(deliveryOrders.body.data[0].orderNumber).toBe("CC-20260101-SUM002");
  });

  it("responde 404 con formato de error en rutas desconocidas", async () => {
    const response = await request(app).get("/api/v1/ruta-inexistente");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
