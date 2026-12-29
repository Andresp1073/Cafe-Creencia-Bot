import { once } from "node:events";
import type { Server } from "node:http";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp, type CreateAppOptions } from "../../src/app.js";
import { authHeadersFor, createTestUser, resetDatabase, TEST_ORIGIN } from "../helpers/db.js";

const SECRET = "test-bot-service-secret";

const login = (app: ReturnType<typeof createApp>, email: string, password: string) =>
  request(app).post("/api/v1/auth/login").set("Origin", TEST_ORIGIN).send({ email, password });

const openServer = async (
  app: ReturnType<typeof createApp>,
): Promise<{ server: Server; baseUrl: string }> => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("No se pudo obtener el puerto de pruebas");
  }
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
};

const closeServer = async (server: Server) => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
};

const catalogRequest = (baseUrl: string, forwardedFor?: string) =>
  fetch(`${baseUrl}/api/v1/catalog/products`, {
    headers: forwardedFor ? { "X-Forwarded-For": forwardedFor } : undefined,
  });

describe("rate limiting y trust proxy", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("limita el login por IP y cuenta sin contar intentos exitosos", async () => {
    const { user, password } = await createTestUser({
      email: "login-limit@test.local",
      password: "Password123!",
    });
    await createTestUser({ email: "otro@test.local", password: "Password123!" });
    const app = createApp({
      rateLimits: {
        loginIpAccount: { limit: 2, windowMs: 60_000 },
        loginIp: { limit: 10, windowMs: 60_000 },
      },
    });

    expect((await login(app, user.email, "Incorrecta123!")).status).toBe(401);
    expect((await login(app, user.email, "Incorrecta123!")).status).toBe(401);

    const limited = await login(app, user.email, password);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
    expect(limited.headers["retry-after"]).toBeDefined();

    const otherAccount = await login(app, "otro@test.local", "Incorrecta123!");
    expect(otherAccount.status).toBe(401);

    const freshApp = createApp({
      rateLimits: {
        loginIpAccount: { limit: 1, windowMs: 60_000 },
        loginIp: { limit: 1, windowMs: 60_000 },
      },
    });
    expect((await login(freshApp, user.email, password)).status).toBe(200);
    expect((await login(freshApp, user.email, password)).status).toBe(200);
    expect((await login(freshApp, user.email, password)).status).toBe(200);
  });

  it("aplica un techo por IP al login aunque cambie la cuenta", async () => {
    await createTestUser({ email: "cuenta1@test.local", password: "Password123!" });
    await createTestUser({ email: "cuenta2@test.local", password: "Password123!" });
    await createTestUser({ email: "cuenta3@test.local", password: "Password123!" });
    const app = createApp({
      rateLimits: {
        loginIpAccount: { limit: 50, windowMs: 60_000 },
        loginIp: { limit: 2, windowMs: 60_000 },
      },
    });

    expect((await login(app, "cuenta1@test.local", "Incorrecta123!")).status).toBe(401);
    expect((await login(app, "cuenta2@test.local", "Incorrecta123!")).status).toBe(401);
    const limited = await login(app, "cuenta3@test.local", "Password123!");
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
  });

  it("limita el cambio de contrasena por usuario autenticado", async () => {
    const { user } = await createTestUser({ email: "password@test.local" });
    const headers = await authHeadersFor(user);
    const app = createApp({
      rateLimits: {
        passwordUser: { limit: 2, windowMs: 60_000 },
      },
    });

    const change = () =>
      request(app).patch("/api/v1/auth/password").set(headers).send({
        currentPassword: "Incorrecta123!",
        newPassword: "NuevaPassword123!",
      });

    expect((await change()).status).toBe(400);
    expect((await change()).status).toBe(400);
    const limited = await change();
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
  });

  it("separa cuotas administrativas de lectura, escritura y usuario", async () => {
    const { user: staff } = await createTestUser({ role: "STAFF" });
    const { user: otherStaff } = await createTestUser({ role: "STAFF" });
    const staffHeaders = await authHeadersFor(staff);
    const otherHeaders = await authHeadersFor(otherStaff);
    const app = createApp({
      rateLimits: {
        adminWriteUser: { limit: 1, windowMs: 60_000 },
        adminReadUser: { limit: 2, windowMs: 60_000 },
        adminIp: { limit: 100, windowMs: 60_000 },
      },
    });

    expect(
      (
        await request(app)
          .post("/api/v1/admin/products")
          .set(staffHeaders)
          .send({ name: "Producto uno" })
      ).status,
    ).toBe(201);
    const writeLimited = await request(app)
      .post("/api/v1/admin/products")
      .set(staffHeaders)
      .send({ name: "Producto dos" });
    expect(writeLimited.status).toBe(429);
    expect(writeLimited.body.error.code).toBe("RATE_LIMITED");

    expect((await request(app).get("/api/v1/admin/products").set(staffHeaders)).status).toBe(200);
    expect(
      (
        await request(app)
          .post("/api/v1/admin/products")
          .set(otherHeaders)
          .send({ name: "Producto de otro usuario" })
      ).status,
    ).toBe(201);

    const readApp = createApp({
      rateLimits: {
        adminReadUser: { limit: 1, windowMs: 60_000 },
        adminWriteUser: { limit: 1, windowMs: 60_000 },
      },
    });
    expect((await request(readApp).get("/api/v1/admin/products").set(staffHeaders)).status).toBe(
      200,
    );
    expect((await request(readApp).get("/api/v1/admin/products").set(staffHeaders)).status).toBe(
      429,
    );
    expect(
      (
        await request(readApp)
          .post("/api/v1/admin/products")
          .set(staffHeaders)
          .send({ name: "Producto pese a lectura agotada" })
      ).status,
    ).toBe(201);
  });

  it("aplica el techo administrativo por IP antes de autenticar", async () => {
    const app = createApp({
      rateLimits: {
        adminIp: { limit: 2, windowMs: 60_000 },
        adminReadUser: { limit: 100, windowMs: 60_000 },
      },
    });

    expect((await request(app).get("/api/v1/admin/products")).status).toBe(401);
    expect((await request(app).get("/api/v1/admin/products")).status).toBe(401);
    const limited = await request(app).get("/api/v1/admin/products");
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
  });

  it("limita el catalogo publico por IP y mantiene un techo general de API", async () => {
    const app = createApp({
      rateLimits: {
        catalogIp: { limit: 2, windowMs: 60_000 },
      },
    });

    expect((await request(app).get("/api/v1/catalog/products")).status).toBe(200);
    expect((await request(app).get("/api/v1/catalog/products")).status).toBe(200);
    const limited = await request(app).get("/api/v1/catalog/products");
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
    expect(limited.headers["retry-after"]).toBeDefined();

    const generalApp = createApp({
      rateLimits: {
        apiIp: { limit: 1, windowMs: 60_000 },
      },
    });
    expect((await request(generalApp).get("/api/v1/catalog/products")).status).toBe(200);
    expect((await request(generalApp).get("/api/v1/catalog/flavors")).status).toBe(429);
  });

  it("autentica al bot antes de consumir su cuota y separa el limite de creacion de pedidos", async () => {
    const app = createApp({
      rateLimits: {
        botIp: { limit: 2, windowMs: 60_000 },
        botOrderCreate: { limit: 1, windowMs: 60_000 },
      },
    });

    for (let index = 0; index < 3; index += 1) {
      const rejected = await request(app)
        .get("/api/v1/bot/payment-methods")
        .set("x-bot-service-secret", "incorrecto");
      expect(rejected.status).toBe(401);
    }

    const validHeaders = { "x-bot-service-secret": SECRET };
    expect((await request(app).get("/api/v1/bot/payment-methods").set(validHeaders)).status).toBe(
      200,
    );
    expect((await request(app).get("/api/v1/bot/payment-methods").set(validHeaders)).status).toBe(
      200,
    );
    expect((await request(app).get("/api/v1/bot/payment-methods").set(validHeaders)).status).toBe(
      429,
    );

    const orderApp = createApp({
      rateLimits: {
        botOrderCreate: { limit: 1, windowMs: 60_000 },
      },
    });
    expect(
      (await request(orderApp).post("/api/v1/bot/orders").set(validHeaders).send({})).status,
    ).toBe(400);
    expect(
      (await request(orderApp).post("/api/v1/bot/orders").set(validHeaders).send({})).status,
    ).toBe(429);
    expect(
      (await request(orderApp).get("/api/v1/bot/payment-methods").set(validHeaders)).status,
    ).toBe(200);
  });

  it("aplica limites propios a health, readiness, OpenAPI y documentacion", async () => {
    const app = createApp({
      rateLimits: {
        healthIp: { limit: 1, windowMs: 60_000 },
        readinessIp: { limit: 1, windowMs: 60_000 },
        openApiIp: { limit: 1, windowMs: 60_000 },
        docsIp: { limit: 1, windowMs: 60_000 },
      },
    });

    expect((await request(app).get("/health")).status).toBe(200);
    expect((await request(app).get("/health")).status).toBe(429);

    expect((await request(app).get("/health/ready")).status).toBe(200);
    expect((await request(app).get("/health/ready")).status).toBe(429);

    expect((await request(app).get("/openapi.json")).status).toBe(200);
    expect((await request(app).get("/openapi.json")).status).toBe(429);

    expect((await request(app).get("/docs/")).status).toBe(200);
    expect((await request(app).get("/docs/")).status).toBe(429);
  });

  it("ignora X-Forwarded-For con trust proxy desactivado o con un proxy no confiable", async () => {
    const disabled = createApp({
      trustProxy: false as CreateAppOptions["trustProxy"],
      rateLimits: { catalogIp: { limit: 1, windowMs: 60_000 } },
    });
    const disabledServer = await openServer(disabled);
    try {
      expect((await catalogRequest(disabledServer.baseUrl, "198.51.100.1")).status).toBe(200);
      expect((await catalogRequest(disabledServer.baseUrl, "198.51.100.2")).status).toBe(429);
    } finally {
      await closeServer(disabledServer.server);
    }

    const untrusted = createApp({
      trustProxy: ["10.0.0.0/8"],
      rateLimits: { catalogIp: { limit: 1, windowMs: 60_000 } },
    });
    const untrustedServer = await openServer(untrusted);
    try {
      expect((await catalogRequest(untrustedServer.baseUrl, "198.51.100.3")).status).toBe(200);
      expect((await catalogRequest(untrustedServer.baseUrl, "198.51.100.4")).status).toBe(429);
    } finally {
      await closeServer(untrustedServer.server);
    }
  });

  it("respeta X-Forwarded-For solo detras del proxy explicito y usa la IP mas a la derecha", async () => {
    const app = createApp({
      trustProxy: ["127.0.0.1"],
      rateLimits: { catalogIp: { limit: 1, windowMs: 60_000 } },
    });
    const opened = await openServer(app);
    try {
      expect((await catalogRequest(opened.baseUrl, "198.51.100.10")).status).toBe(200);
      expect((await catalogRequest(opened.baseUrl, "198.51.100.10")).status).toBe(429);
      expect((await catalogRequest(opened.baseUrl, "198.51.100.20")).status).toBe(200);
      expect((await catalogRequest(opened.baseUrl, "203.0.113.1, 198.51.100.20")).status).toBe(429);
      expect((await catalogRequest(opened.baseUrl, "203.0.113.99, 198.51.100.30")).status).toBe(
        200,
      );
    } finally {
      await closeServer(opened.server);
    }
  });
});
