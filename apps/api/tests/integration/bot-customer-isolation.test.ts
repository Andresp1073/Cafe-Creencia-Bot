import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../../src/lib/prisma.js";
import { identifyCustomer } from "../../src/modules/bot/bot-customers.service.js";
import {
  cancelCustomerOrder,
  getCustomerOrder,
  listCustomerOrders,
} from "../../src/modules/bot/bot-orders.service.js";
import { AppError } from "../../src/utils/app-error.js";
import { resetDatabase } from "../helpers/db.js";

const SHARED_PHONE = "+57 300 123 4567";
const TELEGRAM_A = "111000111";
const TELEGRAM_B = "222000222";

const createTelegramCustomer = (telegramId: string, name: string) =>
  prisma.customer.create({
    data: {
      telegramId,
      name,
      phone: SHARED_PHONE,
    },
  });

const createPendingOrder = (customerId: string, orderNumber: string) =>
  prisma.order.create({
    data: {
      orderNumber,
      customerId,
      status: "PENDING",
      deliveryMethod: "PICKUP",
      subtotalCents: 1850,
      totalCents: 1850,
    },
  });

const expectOrderNotFound = async (operation: () => Promise<unknown>) => {
  let thrown: unknown;

  try {
    await operation();
  } catch (error) {
    thrown = error;
  }

  expect(thrown).toBeInstanceOf(AppError);
  const appError = thrown as AppError;
  expect(appError.message).toBe("Pedido no encontrado");
  expect(appError.statusCode).toBe(404);
  expect(appError.code).toBe("NOT_FOUND");
};

describe("aislamiento de clientes y pedidos del bot", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("lista solo los pedidos del cliente A cuando A y B comparten telefono", async () => {
    const customerA = await createTelegramCustomer(TELEGRAM_A, "Cliente A");
    const customerB = await createTelegramCustomer(TELEGRAM_B, "Cliente B");
    const orderA = await createPendingOrder(customerA.id, "TEST-A-0001");
    const orderB = await createPendingOrder(customerB.id, "TEST-B-0001");

    const result = await listCustomerOrders(TELEGRAM_A, { page: 1, limit: 20 });

    expect(result.meta.total).toBe(1);
    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.id).toBe(orderA.id);
    expect(result.data.some((order) => order.id === orderB.id)).toBe(false);
  });

  it("rechaza consultar el detalle de un pedido ajeno con Pedido no encontrado", async () => {
    await createTelegramCustomer(TELEGRAM_A, "Cliente A");
    const customerB = await createTelegramCustomer(TELEGRAM_B, "Cliente B");
    const orderB = await createPendingOrder(customerB.id, "TEST-B-0002");

    await expectOrderNotFound(() => getCustomerOrder(TELEGRAM_A, orderB.id));
  });

  it("rechaza cancelar un pedido ajeno y mantiene el pedido de B en PENDING", async () => {
    await createTelegramCustomer(TELEGRAM_A, "Cliente A");
    const customerB = await createTelegramCustomer(TELEGRAM_B, "Cliente B");
    const orderB = await createPendingOrder(customerB.id, "TEST-B-0003");

    await expectOrderNotFound(() => cancelCustomerOrder(TELEGRAM_A, orderB.id));

    const orderAfter = await prisma.order.findUniqueOrThrow({ where: { id: orderB.id } });
    expect(orderAfter.status).toBe("PENDING");
    expect(orderAfter.cancelledAt).toBeNull();
    expect(orderAfter.cancelledBy).toBeNull();
  });

  it("identifica un telegramId nuevo sin reutilizar ni modificar el cliente que ya usa el telefono", async () => {
    const existing = await prisma.customer.create({
      data: {
        telegramId: TELEGRAM_A,
        name: "Cliente A",
        phone: SHARED_PHONE,
        deliveryAddress: "Calle 1 # 2-3",
      },
    });

    const identifyInput = {
      telegramId: TELEGRAM_B,
      telegramUsername: "@cliente_b",
      displayName: "Cliente B",
      phone: SHARED_PHONE,
    };
    const created = await identifyCustomer(identifyInput);

    expect(created.id).not.toBe(existing.id);
    expect(created.telegramId).toBe(TELEGRAM_B);
    expect(created.name).toBe("Cliente B");
    expect(await prisma.customer.count()).toBe(2);

    const existingAfter = await prisma.customer.findUniqueOrThrow({ where: { id: existing.id } });
    expect(existingAfter).toEqual(existing);
  });
});
