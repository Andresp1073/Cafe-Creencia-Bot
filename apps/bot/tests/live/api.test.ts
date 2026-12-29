import { describe, expect, it } from "vitest";

import { createHttpClient } from "../../src/services/api/http-client.js";
import { createCatalogService } from "../../src/services/catalog/catalog.service.js";

const liveBaseUrl = process.env.BOT_LIVE_API_URL ?? "";
const describeLive = liveBaseUrl ? describe : describe.skip;

describeLive("API real (smoke opcional)", () => {
  const service = createCatalogService(
    createHttpClient({
      baseUrl: liveBaseUrl || "http://127.0.0.1:3000",
      timeoutMs: 8000,
    }),
  );

  it("consulta la primera pagina del catalogo", async () => {
    const page = await service.listProducts(1);

    expect(page.meta.page).toBe(1);
    expect(page.meta.limit).toBe(5);
    expect(Array.isArray(page.data)).toBe(true);
  });

  it("consulta sabores, presentaciones y precios", async () => {
    const flavors = await service.listFlavors();
    const presentations = await service.listPresentations();
    const prices = await service.listPricedVariants(1);

    expect(Array.isArray(flavors)).toBe(true);
    expect(Array.isArray(presentations)).toBe(true);
    expect(Array.isArray(prices.data)).toBe(true);
    expect(prices.meta.page).toBe(1);
  });
});
