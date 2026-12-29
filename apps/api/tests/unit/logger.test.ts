import { Writable } from "node:stream";

import { Prisma } from "@cafe-creencia/database";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import {
  createHttpLogger,
  createLogger,
  logger as appLogger,
  REDACT_PATHS,
  serializeErrorForLog,
} from "../../src/lib/logger.js";
import { errorHandler } from "../../src/middlewares/error-handler.js";

const SECRET = "secreto-sintetico-bot-fase-1-no-real";
const BEARER = "Bearer token.sintetico.fase1";
const COOKIE = "sesion=cookie-sintetica-fase1";
const TELEGRAM_ID = "998877665544";
const CUSTOMER_ID = "cliente_sintetico_fase1";
const QUERY_SECRET = "token-query-sintetico-fase1";
const EMAIL = "cliente.sintetico@example.test";
const CSRF = "csrf-sintetico-fase3";
const SESSION_TOKEN = "jwt.sintetico.sesion.fase3";
const PASSWORD = "ContrasenaSinteticaFase3!";

const capturedLogger = () => {
  let output = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      output += chunk.toString();
      callback();
    },
  });

  return {
    logger: createLogger("info", stream),
    output: () => output,
  };
};

const waitForFinish = () => new Promise((resolve) => setImmediate(resolve));

describe("logger HTTP seguro", () => {
  it("registra solo metodo, ruta patron, estado y latencia sin secretos ni query", async () => {
    const { logger, output } = capturedLogger();
    const app = express();
    app.use(createHttpLogger(logger));
    app.get("/api/v1/customers/:customerId", (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const response = await request(app)
      .get(`/api/v1/customers/${CUSTOMER_ID}`)
      .query({ telegramId: TELEGRAM_ID, email: EMAIL, token: QUERY_SECRET })
      .set("x-bot-service-secret", SECRET)
      .set("authorization", BEARER)
      .set("x-csrf-token", CSRF)
      .set("cookie", COOKIE);

    expect(response.status).toBe(200);
    await waitForFinish();

    const raw = output();
    expect(raw.length).toBeGreaterThan(0);
    for (const sensitive of [
      SECRET,
      BEARER,
      COOKIE,
      CSRF,
      TELEGRAM_ID,
      CUSTOMER_ID,
      QUERY_SECRET,
      EMAIL,
    ]) {
      expect(raw).not.toContain(sensitive);
    }

    const record = JSON.parse(raw.trim());
    expect(record.req).toEqual({
      method: "GET",
      route: "/api/v1/customers/:customerId",
    });
    expect(record.res).toEqual({ statusCode: 200 });
    expect(record.req).not.toHaveProperty("headers");
    expect(record.req).not.toHaveProperty("query");
    expect(typeof record.responseTime).toBe("number");
  });

  it("no registra la URL ni la query de una solicitud no encontrada", async () => {
    const { logger, output } = capturedLogger();
    const app = express();
    app.use(createHttpLogger(logger));

    const response = await request(app)
      .get(`/ruta-inexistente/${CUSTOMER_ID}`)
      .query({ telegramId: TELEGRAM_ID, email: EMAIL })
      .set("x-bot-service-secret", SECRET);

    expect(response.status).toBe(404);
    await waitForFinish();

    const raw = output();
    for (const sensitive of [SECRET, TELEGRAM_ID, CUSTOMER_ID, EMAIL]) {
      expect(raw).not.toContain(sensitive);
    }

    const record = JSON.parse(raw.trim());
    expect(record.req).toEqual({ method: "GET", route: "unmatched" });
    expect(record.res).toEqual({ statusCode: 404 });
  });

  it("el manejador de errores no registra URL, query, parametros ni secretos", async () => {
    const spy = vi.spyOn(appLogger, "error");
    const app = express();
    app.use(createHttpLogger(appLogger));
    app.get("/api/v1/fallo/:customerId", () => {
      throw new Error("fallo sintetico de prueba");
    });
    app.use(errorHandler);

    const response = await request(app)
      .get(`/api/v1/fallo/${CUSTOMER_ID}`)
      .query({ token: QUERY_SECRET })
      .set("x-bot-service-secret", SECRET);

    expect(response.status).toBe(500);
    expect(spy).toHaveBeenCalledWith(
      {
        err: { type: "Error" },
        method: "GET",
        route: "/api/v1/fallo/:customerId",
      },
      "Error no manejado",
    );
    const logged = JSON.stringify(spy.mock.calls);
    for (const sensitive of [SECRET, CUSTOMER_ID, QUERY_SECRET, "fallo sintetico de prueba"]) {
      expect(logged).not.toContain(sensitive);
    }
    spy.mockRestore();
  });

  it("redacta encabezados sensibles, query, parametros y URL como defensa adicional", () => {
    const { logger, output } = capturedLogger();
    logger.info(
      {
        req: {
          headers: {
            "x-bot-service-secret": SECRET,
            authorization: BEARER,
            cookie: COOKIE,
            "x-csrf-token": CSRF,
          },
          query: { telegramId: TELEGRAM_ID },
          params: { customerId: CUSTOMER_ID },
          url: `/api/v1/customers/${CUSTOMER_ID}?telegramId=${TELEGRAM_ID}`,
          body: {
            currentPassword: PASSWORD,
            newPassword: PASSWORD,
            csrfToken: CSRF,
            sessionToken: SESSION_TOKEN,
          },
        },
        headers: { "x-bot-service-secret": SECRET, "x-csrf-token": CSRF },
        currentPassword: PASSWORD,
        newPassword: PASSWORD,
        csrfToken: CSRF,
        sessionToken: SESSION_TOKEN,
      },
      "prueba de redaccion",
    );

    expect(REDACT_PATHS).toContain("req.headers['x-bot-service-secret']");
    const raw = output();
    for (const sensitive of [
      SECRET,
      BEARER,
      COOKIE,
      CSRF,
      PASSWORD,
      SESSION_TOKEN,
      TELEGRAM_ID,
      CUSTOMER_ID,
    ]) {
      expect(raw).not.toContain(sensitive);
    }

    const record = JSON.parse(raw.trim());
    expect(record.req.headers["x-bot-service-secret"]).toBe("[REDACTED]");
    expect(record.req.headers.authorization).toBe("[REDACTED]");
    expect(record.req.headers.cookie).toBe("[REDACTED]");
    expect(record.req.headers["x-csrf-token"]).toBe("[REDACTED]");
    expect(record.req.query).toBe("[REDACTED]");
    expect(record.req.params).toBe("[REDACTED]");
    expect(record.req.url).toBe("[REDACTED]");
    expect(record.req.body).toBe("[REDACTED]");
    expect(record.req).not.toHaveProperty("currentPassword");
    expect(record.req).not.toHaveProperty("newPassword");
    expect(record.req).not.toHaveProperty("csrfToken");
    expect(record.req).not.toHaveProperty("sessionToken");
    expect(record.headers["x-bot-service-secret"]).toBe("[REDACTED]");
    expect(record.headers["x-csrf-token"]).toBe("[REDACTED]");
    expect(record.currentPassword).toBe("[REDACTED]");
    expect(record.newPassword).toBe("[REDACTED]");
    expect(record.csrfToken).toBe("[REDACTED]");
    expect(record.sessionToken).toBe("[REDACTED]");
  });

  it("reduce errores Prisma a tipo y codigo sin mensaje, stack ni metadatos", () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed on the fields: (`email`)",
      {
        code: "P2002",
        clientVersion: "6.19.3",
        meta: { target: ["email"], secret: "meta-sintetica-no-real" },
      },
    );

    const first = serializeErrorForLog(prismaError);
    const second = serializeErrorForLog(first);
    const serialized = JSON.stringify(second);

    expect(first).toEqual({ type: "PrismaClientKnownRequestError", code: "P2002" });
    expect(second).toEqual({ type: "PrismaClientKnownRequestError", code: "P2002" });
    expect(serialized).not.toContain("email");
    expect(serialized).not.toContain("6.19.3");
    expect(serialized).not.toContain("meta-sintetica-no-real");
    expect(serialized).not.toContain("Unique constraint");
    expect(serialized).not.toContain("stack");
    expect(serialized).not.toContain("message");
    expect(serialized).not.toContain("clientVersion");
    expect(serialized).not.toContain("meta");
  });

  it("conserva el codigo seguro de errores de inicializacion Prisma", () => {
    const prismaError = new Prisma.PrismaClientInitializationError(
      "Can't reach database server at secreto.internal:5432",
      "6.19.3",
      "P1001",
    );

    const serialized = JSON.stringify(serializeErrorForLog(prismaError));

    expect(serialized).toContain('"type":"PrismaClientInitializationError"');
    expect(serialized).toContain('"code":"P1001"');
    expect(serialized).not.toContain("secreto.internal");
    expect(serialized).not.toContain("6.19.3");
    expect(serialized).not.toContain("Can't reach");
  });

  it("no expone mensaje, stack ni propiedades enumerables de errores genericos", () => {
    const error = Object.assign(new Error("fallo con token=sintetico-secreto"), {
      token: "propiedad-enumerable-sensible",
      code: "ECONNREFUSED",
    });

    const serialized = JSON.stringify(serializeErrorForLog(error));

    expect(serialized).toBe('{"type":"Error","code":"ECONNREFUSED"}');
    expect(serialized).not.toContain("sintetico-secreto");
    expect(serialized).not.toContain("propiedad-enumerable-sensible");
    expect(serialized).not.toContain("stack");
  });
});
