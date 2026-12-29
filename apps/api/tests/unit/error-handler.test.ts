import { Prisma } from "@cafe-creencia/database";
import express, { type RequestHandler } from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { logger } from "../../src/lib/logger.js";
import { errorHandler } from "../../src/middlewares/error-handler.js";
import { notFoundHandler } from "../../src/middlewares/not-found.js";

const buildApp = (handler: RequestHandler) => {
  const app = express();
  app.get("/test/:customerId", handler);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

const SENSITIVE_ERROR_MESSAGE = "Unique constraint failed on email=cliente@example.test";
const SENSITIVE_META_VALUE = "meta-sensible-no-real";
const SENSITIVE_STACK_VALUE = "stack-sensible-no-real";

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(`${SENSITIVE_ERROR_MESSAGE} ${SENSITIVE_STACK_VALUE}`, {
    code,
    clientVersion: "6.19.3",
    meta: {
      target: ["email"],
      modelName: "Customer",
      secret: SENSITIVE_META_VALUE,
    },
  });

describe("manejador de errores F-12", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("responde P2002 con 409 generico sin metadatos de Prisma", async () => {
    const logSpy = vi.spyOn(logger, "error");
    const app = buildApp(() => {
      throw prismaError("P2002");
    });

    const response = await request(app).get("/test/cliente-sintetico");

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "UNIQUE_CONSTRAINT",
        message: "Ya existe un registro con esos datos",
      },
    });
    const serialized = JSON.stringify(response.body);
    for (const sensitive of [
      SENSITIVE_ERROR_MESSAGE,
      SENSITIVE_META_VALUE,
      SENSITIVE_STACK_VALUE,
      "clientVersion",
      "modelName",
      "target",
      "meta",
      "details",
      "cliente@example.test",
      "Customer",
    ]) {
      expect(serialized).not.toContain(sensitive);
    }
    expect(logSpy).not.toHaveBeenCalled();
  });

  it("registra un error Prisma no manejado solo con tipo y codigo seguros", async () => {
    const logSpy = vi.spyOn(logger, "error");
    const app = buildApp(() => {
      throw prismaError("P2024");
    });

    const response = await request(app).get("/test/cliente-sintetico");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" },
    });
    expect(logSpy).toHaveBeenCalledWith(
      {
        err: { type: "PrismaClientKnownRequestError", code: "P2024" },
        method: "GET",
        route: "/test/:customerId",
      },
      "Error no manejado",
    );

    const logged = JSON.stringify(logSpy.mock.calls);
    for (const sensitive of [
      SENSITIVE_ERROR_MESSAGE,
      SENSITIVE_META_VALUE,
      SENSITIVE_STACK_VALUE,
      "clientVersion",
      "modelName",
      "email",
      "Customer",
      "stack",
      "meta",
    ]) {
      expect(logged).not.toContain(sensitive);
    }
  });

  it("no expone mensaje ni stack de errores genericos en respuestas ni logs", async () => {
    const logSpy = vi.spyOn(logger, "error");
    const app = buildApp(() => {
      const error = Object.assign(new Error(`token=${SENSITIVE_META_VALUE}`), {
        stack: SENSITIVE_STACK_VALUE,
      });
      throw error;
    });

    const response = await request(app).get("/test/cliente-sintetico?token=query-sensible");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" },
    });
    expect(logSpy).toHaveBeenCalledWith(
      {
        err: { type: "Error" },
        method: "GET",
        route: "/test/:customerId",
      },
      "Error no manejado",
    );

    const serialized = `${JSON.stringify(response.body)} ${JSON.stringify(logSpy.mock.calls)}`;
    for (const sensitive of [
      SENSITIVE_META_VALUE,
      SENSITIVE_STACK_VALUE,
      "query-sensible",
      "cliente-sintetico",
      "token=",
      "stack",
    ]) {
      expect(serialized).not.toContain(sensitive);
    }
  });

  it("responde 404 generico sin reflejar metodo, ruta ni query", async () => {
    const app = buildApp((_req, res) => {
      res.status(200).json({ ok: true });
    });

    const response = await request(app)
      .post("/ruta-secreta/cliente-sintetico")
      .query({ token: "query-sensible" })
      .send({ email: "cliente@example.test" });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Ruta no encontrada" },
    });
    const serialized = JSON.stringify(response.body);
    for (const sensitive of [
      "POST",
      "ruta-secreta",
      "cliente-sintetico",
      "query-sensible",
      "cliente@example.test",
    ]) {
      expect(serialized).not.toContain(sensitive);
    }
  });
});
