import { describe, expect, it, vi } from "vitest";

import type { HttpClient } from "../../src/services/api/http-client.js";
import { createCatalogService } from "../../src/services/catalog/catalog.service.js";
import {
  chocolateFlavor,
  classicProduct,
  largePresentation,
  makeMeta,
  makeProductsPage,
  makeVariantsPage,
  pricedVariant,
} from "../fixtures/catalog.js";

interface RecordedCall {
  path: string;
  query?: Record<string, string | number | undefined>;
}

const makeHttp = (): { http: HttpClient; calls: RecordedCall[] } => {
  const calls: RecordedCall[] = [];

  const get = vi.fn(
    async (path: string, _schema: unknown, query?: Record<string, string | number | undefined>) => {
      calls.push({ path, query });

      if (path === "/api/v1/catalog/products") {
        return makeProductsPage();
      }

      if (path.startsWith("/api/v1/catalog/products/")) {
        return { data: classicProduct };
      }

      if (path === "/api/v1/catalog/flavors") {
        return { data: [chocolateFlavor] };
      }

      if (path === "/api/v1/catalog/presentations") {
        return { data: [largePresentation] };
      }

      if (path === "/api/v1/catalog/variants") {
        return makeVariantsPage();
      }

      throw new Error(`Ruta inesperada: ${path}`);
    },
  );

  return {
    http: { get } as unknown as HttpClient,
    calls,
  };
};

describe("catalog.service", () => {
  it("aplica los tamanos de pagina del bot", async () => {
    const { http, calls } = makeHttp();
    const service = createCatalogService(http);

    await service.listProducts();
    await service.listProducts(3);
    await service.listPricedVariants(2);
    await service.listVariantsByPresentation("prs_250", 4);

    expect(calls[0]).toEqual({
      path: "/api/v1/catalog/products",
      query: { page: 1, limit: 5 },
    });
    expect(calls[1]?.query).toEqual({ page: 3, limit: 5 });
    expect(calls[2]?.query).toEqual({
      page: 2,
      limit: 5,
      productId: undefined,
      flavorId: undefined,
      presentationId: undefined,
    });
    expect(calls[3]?.query).toEqual({
      page: 4,
      limit: 8,
      productId: undefined,
      flavorId: undefined,
      presentationId: "prs_250",
    });
  });

  it("normaliza paginas invalidas a la primera", async () => {
    const { http, calls } = makeHttp();
    const service = createCatalogService(http);

    await service.listProducts(0);
    await service.listProducts(-5);

    expect(calls[0]?.query).toEqual({ page: 1, limit: 5 });
    expect(calls[1]?.query).toEqual({ page: 1, limit: 5 });
  });

  it("desempaqueta el detalle y las listas simples", async () => {
    const { http } = makeHttp();
    const service = createCatalogService(http);

    await expect(service.getProduct("prod_clasico")).resolves.toEqual(classicProduct);
    await expect(service.listFlavors()).resolves.toEqual([chocolateFlavor]);
    await expect(service.listPresentations()).resolves.toEqual([largePresentation]);
  });

  it("conserva la meta de paginacion", async () => {
    const { http } = makeHttp();
    const service = createCatalogService(http);
    const page = await service.listPricedVariants(1);

    expect(page.data).toEqual([pricedVariant]);
    expect(page.meta).toEqual(makeMeta({ limit: 5, total: 1 }));
  });
});
