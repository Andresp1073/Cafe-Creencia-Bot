import { describe, expect, it } from "vitest";

import { ApiError, createHttpClient, type FetchLike } from "../../src/services/api/http-client.js";
import { productListResponseSchema } from "../../src/services/api/schemas.js";
import { classicProduct, makeMeta } from "../fixtures/catalog.js";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const makeClient = (fetchImpl: FetchLike) =>
  createHttpClient({
    baseUrl: "http://localhost:3000/",
    timeoutMs: 1000,
    fetchImpl,
  });

describe("http-client", () => {
  it("construye la URL, agrega query y valida la respuesta", async () => {
    let requested: URL | undefined;
    let receivedInit: RequestInit | undefined;

    const fetchImpl: FetchLike = async (input, init) => {
      requested = input instanceof URL ? input : new URL(String(input));
      receivedInit = init;
      return jsonResponse({
        data: [classicProduct],
        meta: makeMeta({ total: 1, totalPages: 1 }),
      });
    };

    const client = makeClient(fetchImpl);
    const response = await client.get("/api/v1/catalog/products", productListResponseSchema, {
      page: 2,
      limit: 5,
      ignored: undefined,
    });

    expect(response.data).toHaveLength(1);
    expect(requested?.toString()).toBe(
      "http://localhost:3000/api/v1/catalog/products?page=2&limit=5",
    );
    expect(receivedInit?.method).toBe("GET");
    expect(receivedInit?.signal).toBeDefined();
  });

  it("propaga los errores de negocio de la API", async () => {
    const fetchImpl: FetchLike = async () =>
      jsonResponse({ error: { code: "NOT_FOUND", message: "Producto no encontrado" } }, 404);

    const client = makeClient(fetchImpl);

    await expect(
      client.get("/api/v1/catalog/products/missing", productListResponseSchema),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "NOT_FOUND",
      message: "Producto no encontrado",
      status: 404,
    });
  });

  it("convierte respuestas no JSON en INVALID_RESPONSE", async () => {
    const fetchImpl: FetchLike = async () => new Response("texto plano", { status: 200 });

    const client = makeClient(fetchImpl);

    await expect(
      client.get("/api/v1/catalog/products", productListResponseSchema),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE", status: 200 });
  });

  it("convierte respuestas con forma inesperada en INVALID_RESPONSE", async () => {
    const fetchImpl: FetchLike = async () => jsonResponse({ data: "no-lista" });
    const client = makeClient(fetchImpl);

    await expect(
      client.get("/api/v1/catalog/products", productListResponseSchema),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("convierte errores HTTP sin envoltura en HTTP_ERROR", async () => {
    const fetchImpl: FetchLike = async () => jsonResponse({ unexpected: true }, 500);
    const client = makeClient(fetchImpl);

    await expect(
      client.get("/api/v1/catalog/products", productListResponseSchema),
    ).rejects.toMatchObject({ code: "HTTP_ERROR", status: 500 });
  });

  it("traduce timeouts y fallos de red", async () => {
    const timeoutError = new Error("timeout");
    timeoutError.name = "TimeoutError";

    await expect(
      makeClient(async () => {
        throw timeoutError;
      }).get("/api/v1/catalog/products", productListResponseSchema),
    ).rejects.toMatchObject({ code: "TIMEOUT" });

    await expect(
      makeClient(async () => {
        throw new Error("boom");
      }).get("/api/v1/catalog/products", productListResponseSchema),
    ).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });

  it("expone una clase ApiError identificable", () => {
    const error = new ApiError("fallo", "TEST", 500);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ApiError");
    expect(error.status).toBe(500);
  });
});
