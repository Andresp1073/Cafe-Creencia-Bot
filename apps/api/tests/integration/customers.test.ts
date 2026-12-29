import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../../src/lib/prisma.js";
import {
  findOrCreateWebCustomer,
  normalizeCustomerPhone,
} from "../../src/modules/customers/customers.service.js";
import { resetDatabase } from "../helpers/db.js";

describe("clientes del canal web", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("normaliza el telefono sin alterar el formato internacional", () => {
    expect(normalizeCustomerPhone(" +57 (300) 123-4567 ")).toBe("+573001234567");
    expect(normalizeCustomerPhone("300 123 4567")).toBe("3001234567");
  });

  it("crea un cliente web distinto aunque exista un cliente de Telegram con el mismo telefono", async () => {
    const telegramCustomer = await prisma.customer.create({
      data: {
        telegramId: "123456789",
        name: "Cliente Telegram",
        phone: "+57 300 123 4567",
        deliveryAddress: "Calle 1 # 2-3",
        deliveryCity: "Bogota",
      },
    });

    const webCustomer = await findOrCreateWebCustomer({
      phone: "+57 300 123 4567",
      name: "Cliente Web",
      email: "web@example.com",
    });

    expect(webCustomer.id).not.toBe(telegramCustomer.id);
    expect(webCustomer.telegramId).toBeNull();
    expect(webCustomer.phone).toBe("+573001234567");
    expect(webCustomer.name).toBe("Cliente Web");
    expect(await prisma.customer.count()).toBe(2);

    const telegramAfter = await prisma.customer.findUniqueOrThrow({
      where: { id: telegramCustomer.id },
    });
    expect(telegramAfter).toEqual(telegramCustomer);
  });

  it("reutiliza el cliente web con el mismo telefono normalizado sin sobrescribir sus datos", async () => {
    const existing = await prisma.customer.create({
      data: {
        telegramId: null,
        name: "Cliente Web Original",
        phone: "+573001234567",
        email: "original@example.com",
        deliveryAddress: "Carrera 10 # 20-30",
        deliveryCity: "Medellin",
      },
    });

    const reused = await findOrCreateWebCustomer({
      phone: "+57 300-123-4567",
      name: "Nombre Nuevo",
      email: "nuevo@example.com",
    });

    expect(reused.id).toBe(existing.id);
    expect(await prisma.customer.count()).toBe(1);

    const after = await prisma.customer.findUniqueOrThrow({ where: { id: existing.id } });
    expect(after.name).toBe("Cliente Web Original");
    expect(after.email).toBe("original@example.com");
    expect(after.deliveryAddress).toBe("Carrera 10 # 20-30");
    expect(after.deliveryCity).toBe("Medellin");
  });
});
