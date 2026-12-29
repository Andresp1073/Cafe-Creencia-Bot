import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";

const DOCS_PATHS = ["/openapi.json", "/docs/", "/docs/swagger-ui-init.js", "/docs/swagger-ui.css"];

describe("exposicion de documentacion API F-13", () => {
  it("oculta OpenAPI y Swagger en produccion sin afectar salud ni API", async () => {
    const app = createApp({ nodeEnv: "production" });

    for (const path of DOCS_PATHS) {
      const response = await request(app).get(path);
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: "NOT_FOUND", message: "Ruta no encontrada" },
      });
      const serialized = JSON.stringify(response.body);
      expect(serialized).not.toContain("openapi");
      expect(serialized).not.toContain("swagger");
      expect(serialized).not.toContain(path);
    }

    expect((await request(app).get("/health")).status).toBe(200);
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
  });

  it("mantiene OpenAPI y Swagger disponibles fuera de produccion", async () => {
    const app = createApp({ nodeEnv: "development" });

    const openApi = await request(app).get("/openapi.json");
    expect(openApi.status).toBe(200);
    expect(openApi.body.openapi).toBe("3.0.3");

    const docs = await request(app).get("/docs/");
    expect(docs.status).toBe(200);
  });
});
