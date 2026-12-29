import { describe, expect, it } from "vitest";

import { AppError } from "../../src/utils/app-error.js";
import { calculateOrderTotals, generateOrderNumber, getOrderDate } from "../../src/utils/order.js";

describe("calculateOrderTotals", () => {
  it("calcula subtotal y total con descuento y envio", () => {
    const totals = calculateOrderTotals(
      [
        { unitPriceCents: 1250, quantity: 2 },
        { unitPriceCents: 500, quantity: 3 },
      ],
      { discountCents: 250, deliveryFeeCents: 400 },
    );

    expect(totals).toEqual({
      subtotalCents: 4000,
      discountCents: 250,
      deliveryFeeCents: 400,
      totalCents: 4150,
    });
  });

  it("rechaza un descuento mayor al subtotal", () => {
    expect(() =>
      calculateOrderTotals([{ unitPriceCents: 100, quantity: 1 }], { discountCents: 200 }),
    ).toThrow(AppError);
  });

  it("rechaza cantidades invalidas", () => {
    expect(() => calculateOrderTotals([{ unitPriceCents: 100, quantity: 0 }])).toThrow(AppError);
  });
});

describe("generateOrderNumber", () => {
  it("genera un numero con fecha y sufijo aleatorio", () => {
    const orderNumber = generateOrderNumber(new Date("2026-01-05T12:00:00Z"));
    expect(orderNumber).toMatch(/^CC-20260105-[0-9A-F]{8}$/);
  });
});

describe("getOrderDate", () => {
  it("usa el dia calendario de Colombia", () => {
    expect(getOrderDate(new Date("2026-01-06T02:00:00Z"))).toBe("20260105");
    expect(getOrderDate(new Date("2026-01-06T05:00:00Z"))).toBe("20260106");
  });
});
