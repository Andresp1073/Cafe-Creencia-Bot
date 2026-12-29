import { randomBytes } from "node:crypto";

import { badRequest } from "./app-error.js";

export interface OrderLineInput {
  unitPriceCents: number;
  quantity: number;
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
}

const assertNonNegativeInteger = (value: number, field: string): void => {
  if (!Number.isInteger(value) || value < 0) {
    throw badRequest(`${field} debe ser un entero mayor o igual a 0`);
  }
};

export const calculateOrderTotals = (
  lines: OrderLineInput[],
  options: { discountCents?: number; deliveryFeeCents?: number } = {},
): OrderTotals => {
  const discountCents = options.discountCents ?? 0;
  const deliveryFeeCents = options.deliveryFeeCents ?? 0;

  assertNonNegativeInteger(discountCents, "discountCents");
  assertNonNegativeInteger(deliveryFeeCents, "deliveryFeeCents");

  const subtotalCents = lines.reduce((total, line) => {
    assertNonNegativeInteger(line.unitPriceCents, "unitPriceCents");
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw badRequest("quantity debe ser un entero mayor a 0");
    }
    return total + line.unitPriceCents * line.quantity;
  }, 0);

  if (discountCents > subtotalCents) {
    throw badRequest("discountCents no puede superar el subtotal");
  }

  return {
    subtotalCents,
    discountCents,
    deliveryFeeCents,
    totalCents: subtotalCents - discountCents + deliveryFeeCents,
  };
};

export const generateOrderNumber = (now: Date = new Date()): string => {
  const date = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");

  const suffix = randomBytes(4).toString("hex").toUpperCase();

  return `CC-${date}-${suffix}`;
};

const bogotaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const getOrderDate = (now: Date = new Date()): string => {
  const parts = bogotaDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";

  return `${year}${month}${day}`;
};
