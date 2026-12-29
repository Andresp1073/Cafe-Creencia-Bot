import { describe, expect, it } from "vitest";

import {
  apiErrorSchema,
  notificationSchema,
  paginationMetaSchema,
  productListResponseSchema,
  productSchema,
} from "../../src/services/api/schemas.js";
import { classicProduct, classicSmallVariant } from "../fixtures/catalog.js";

describe("contratos de la API", () => {
  it("acepta un producto valido", () => {
    expect(productSchema.safeParse(classicProduct).success).toBe(true);
  });

  it("rechaza precios negativos", () => {
    const invalidVariant = { ...classicSmallVariant, priceCents: -1 };
    const invalidProduct = { ...classicProduct, variants: [invalidVariant] };

    expect(productSchema.safeParse(invalidProduct).success).toBe(false);
  });

  it("rechaza variantes sin sabor embebido", () => {
    const invalidVariant = { ...classicSmallVariant } as Record<string, unknown>;
    delete invalidVariant.flavor;
    const invalidProduct = { ...classicProduct, variants: [invalidVariant] };

    expect(productSchema.safeParse(invalidProduct).success).toBe(false);
  });

  it("valida la meta de paginacion", () => {
    expect(
      paginationMetaSchema.safeParse({
        page: 1,
        limit: 5,
        total: 2,
        totalPages: 1,
      }).success,
    ).toBe(true);

    expect(
      paginationMetaSchema.safeParse({
        page: 1,
        limit: 5,
        total: 2,
        totalPages: -1,
      }).success,
    ).toBe(false);
  });

  it("acepta una notificacion reclamada en proceso", () => {
    expect(
      notificationSchema.safeParse({
        id: "ntf_001",
        channel: "TELEGRAM",
        type: "ORDER_STATUS_CHANGED",
        status: "PROCESSING",
        attempts: 1,
        createdAt: "2026-12-18T12:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("valida la envoltura de lista y errores", () => {
    expect(
      productListResponseSchema.safeParse({
        data: [classicProduct],
        meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
      }).success,
    ).toBe(true);

    expect(
      apiErrorSchema.safeParse({
        error: { code: "NOT_FOUND", message: "No encontrado" },
      }).success,
    ).toBe(true);

    expect(apiErrorSchema.safeParse({ error: { code: "" } }).success).toBe(false);
  });
});
