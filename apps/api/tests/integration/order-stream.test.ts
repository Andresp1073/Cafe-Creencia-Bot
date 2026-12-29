import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp, type CreateAppOptions } from "../../src/app.js";
import { orderEvents } from "../../src/lib/order-events.js";
import { getOrderStreamManager } from "../../src/lib/order-streams.js";
import { prisma } from "../../src/lib/prisma.js";
import {
  authHeadersFor,
  createTestSession,
  createTestUser,
  resetDatabase,
  TEST_ORIGIN,
} from "../helpers/db.js";

const SECRET = "test-bot-service-secret";
const TELEGRAM_ID = "123456789";

const openServer = async (options: CreateAppOptions = {}) => {
  const app = createApp(options);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("No se pudo obtener el puerto de pruebas");
  }
  return { app, server, baseUrl: `http://127.0.0.1:${address.port}` };
};

const waitForCondition = async (check: () => boolean, message: string, timeoutMs = 3_000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(message);
};

const connectStream = (baseUrl: string, cookie: string, signal?: AbortSignal) =>
  fetch(`${baseUrl}/api/v1/admin/orders/stream`, {
    headers: {
      Accept: "text/event-stream",
      Cookie: cookie,
    },
    signal,
  });

const closeServer = async (server: Server) => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
};

const seedVariant = async () => {
  const product = await prisma.product.create({ data: { name: "Cafe de origen" } });
  const flavor = await prisma.flavor.create({ data: { name: "Clasico" } });
  const presentation = await prisma.presentation.create({
    data: { name: "250 g", weightGrams: 250 },
  });
  return prisma.productVariant.create({
    data: {
      productId: product.id,
      flavorId: flavor.id,
      presentationId: presentation.id,
      priceCents: 1850,
      stock: 10,
    },
  });
};

const botPost = (baseUrl: string, path: string, body: unknown) =>
  fetch(`${baseUrl}/api/v1/bot${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-bot-service-secret": SECRET,
    },
    body: JSON.stringify(body),
  });

const waitForOrderEvent = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
  const decoder = new TextDecoder();
  let buffer = "";
  const deadline = Date.now() + 5_000;

  while (Date.now() < deadline) {
    const boundary = buffer.match(/\r?\n\r?\n/);
    if (boundary?.index !== undefined) {
      const block = buffer.slice(0, boundary.index);
      buffer = buffer.slice(boundary.index + boundary[0].length);
      const data = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) {
        return JSON.parse(data) as {
          type: string;
          orderId: string;
          orderNumber: string;
          status: string;
        };
      }
      continue;
    }

    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Tiempo de espera agotado para el evento SSE")),
          Math.max(1, deadline - Date.now()),
        );
        timer.unref();
      }),
    ]);
    if (result.done) throw new Error("El flujo SSE termino antes de recibir el evento");
    buffer += decoder.decode(result.value, { stream: true });
  }

  throw new Error("Tiempo de espera agotado para el evento SSE");
};

const waitForStreamEnd = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
  const decoder = new TextDecoder();
  const deadline = Date.now() + 5_000;
  let content = "";

  while (Date.now() < deadline) {
    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Tiempo de espera agotado para cerrar el flujo SSE")),
          Math.max(1, deadline - Date.now()),
        );
        timer.unref();
      }),
    ]);

    if (result.done) {
      return content;
    }

    content += decoder.decode(result.value, { stream: true });
  }

  throw new Error("El flujo SSE no se cerro a tiempo");
};

describe("eventos de pedidos en tiempo real", () => {
  let server: Server | undefined;

  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(async () => {
    if (server) {
      await closeServer(server);
      server = undefined;
    }
  });

  it("rechaza el flujo sin autenticacion", async () => {
    const opened = await openServer();
    server = opened.server;

    const response = await fetch(`${opened.baseUrl}/api/v1/admin/orders/stream`);
    expect(response.status).toBe(401);
  });

  it("cierra el flujo cuando el usuario revoca su sesion", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);
    const opened = await openServer();
    server = opened.server;

    const streamResponse = await fetch(`${opened.baseUrl}/api/v1/admin/orders/stream`, {
      headers: {
        Accept: "text/event-stream",
        Cookie: session.cookie,
      },
    });
    expect(streamResponse.status).toBe(200);
    const reader = streamResponse.body?.getReader();
    if (!reader) throw new Error("El flujo SSE no tiene cuerpo");

    try {
      const logout = await fetch(`${opened.baseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: {
          Cookie: session.cookie,
          Origin: TEST_ORIGIN,
          "X-CSRF-Token": session.csrfToken,
        },
      });
      expect(logout.status).toBe(200);

      const content = await waitForStreamEnd(reader);
      expect(content).toContain(": connected");
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  });

  it("emite un evento inmediato cuando el bot crea un pedido", async () => {
    const { user } = await createTestUser();
    const variant = await seedVariant();
    const opened = await openServer();
    server = opened.server;
    const controller = new AbortController();
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const streamResponse = await fetch(`${opened.baseUrl}/api/v1/admin/orders/stream`, {
        headers: {
          Accept: "text/event-stream",
          ...(await authHeadersFor(user)),
        },
        signal: controller.signal,
      });
      expect(streamResponse.status).toBe(200);
      expect(streamResponse.headers.get("content-type")).toContain("text/event-stream");
      reader = streamResponse.body?.getReader();

      const identified = await botPost(opened.baseUrl, "/customers/identify", {
        telegramId: TELEGRAM_ID,
        displayName: "Cliente Prueba",
      });
      expect(identified.status).toBe(200);

      const added = await botPost(opened.baseUrl, "/cart/items", {
        telegramId: TELEGRAM_ID,
        variantId: variant.id,
        quantity: 1,
      });
      expect(added.status).toBe(201);

      const created = await botPost(opened.baseUrl, "/orders", {
        telegramId: TELEGRAM_ID,
        idempotencyKey: randomUUID(),
        deliveryMethod: "PICKUP",
        customerName: "Cliente Prueba",
        customerPhone: "300 123 4567",
        acceptDataConsent: true,
      });
      expect(created.status).toBe(201);
      const order = ((await created.json()) as { data: { id: string; orderNumber: string } }).data;

      if (!reader) throw new Error("El flujo SSE no tiene cuerpo");
      const event = await waitForOrderEvent(reader);
      expect(event).toMatchObject({
        type: "order.created",
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: "PENDING",
      });

      const updated = await fetch(
        `${opened.baseUrl}/api/v1/admin/orders/${encodeURIComponent(order.id)}/status`,
        {
          method: "PATCH",
          headers: {
            ...(await authHeadersFor(user)),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status: "CONFIRMED" }),
        },
      );
      expect(updated.status).toBe(200);

      const updatedEvent = await waitForOrderEvent(reader);
      expect(updatedEvent).toMatchObject({
        type: "order.updated",
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: "CONFIRMED",
      });
    } finally {
      controller.abort();
      await reader?.cancel().catch(() => undefined);
    }
  });

  it("limita conexiones SSE por usuario y libera cupos al cerrar", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);
    const opened = await openServer({ orderStream: { maxPerUser: 2 } });
    server = opened.server;
    const manager = getOrderStreamManager(opened.app);
    const controllers = [new AbortController(), new AbortController(), new AbortController()];

    try {
      const first = await connectStream(opened.baseUrl, session.cookie, controllers[0].signal);
      const second = await connectStream(opened.baseUrl, session.cookie, controllers[1].signal);
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(manager.count).toBe(2);

      const rejected = await connectStream(opened.baseUrl, session.cookie, controllers[2].signal);
      expect(rejected.status).toBe(429);
      expect(rejected.headers.get("retry-after")).toBeDefined();
      expect(await rejected.json()).toMatchObject({
        error: { code: "SSE_CONNECTION_LIMIT" },
      });

      controllers[0].abort();
      controllers[1].abort();
      await waitForCondition(() => manager.count === 0, "No se liberaron los cupos SSE");

      const reconnected = await connectStream(
        opened.baseUrl,
        session.cookie,
        controllers[2].signal,
      );
      expect(reconnected.status).toBe(200);
      expect(manager.count).toBe(1);
    } finally {
      for (const controller of controllers) controller.abort();
      await waitForCondition(() => manager.count === 0, "El flujo SSE no se limpio").catch(
        () => undefined,
      );
    }
  });

  it("limita conexiones SSE totales de la instancia", async () => {
    const { user: userA } = await createTestUser();
    const { user: userB } = await createTestUser();
    const sessionA = await createTestSession(userA.id);
    const sessionB = await createTestSession(userB.id);
    const opened = await openServer({ orderStream: { maxTotal: 2, maxPerUser: 3 } });
    server = opened.server;
    const manager = getOrderStreamManager(opened.app);
    const controllers = [new AbortController(), new AbortController(), new AbortController()];

    try {
      const first = await connectStream(opened.baseUrl, sessionA.cookie, controllers[0].signal);
      const second = await connectStream(opened.baseUrl, sessionA.cookie, controllers[1].signal);
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      const rejected = await connectStream(opened.baseUrl, sessionB.cookie, controllers[2].signal);
      expect(rejected.status).toBe(429);
      expect(await rejected.json()).toMatchObject({
        error: { code: "SSE_CONNECTION_LIMIT" },
      });

      controllers[0].abort();
      await waitForCondition(() => manager.count === 1, "No se libero el cupo global SSE");

      const admitted = await connectStream(opened.baseUrl, sessionB.cookie, controllers[2].signal);
      expect(admitted.status).toBe(200);
      expect(manager.count).toBe(2);
    } finally {
      for (const controller of controllers) controller.abort();
      await waitForCondition(() => manager.count === 0, "Los flujos SSE no se limpiaron").catch(
        () => undefined,
      );
    }
  });

  it("cierra el flujo SSE al alcanzar la duracion maxima", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);
    const opened = await openServer({
      orderStream: { maxDurationMs: 80, heartbeatMs: 60_000 },
    });
    server = opened.server;
    const manager = getOrderStreamManager(opened.app);
    const controller = new AbortController();

    try {
      const response = await connectStream(opened.baseUrl, session.cookie, controller.signal);
      expect(response.status).toBe(200);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("El flujo SSE no tiene cuerpo");

      const content = await waitForStreamEnd(reader);
      expect(content).toContain(": connected");
      await waitForCondition(() => manager.count === 0, "El flujo no libero su cupo al expirar");
    } finally {
      controller.abort();
      await waitForCondition(() => manager.count === 0, "El flujo SSE no se limpio").catch(
        () => undefined,
      );
    }
  });

  it("revalida la sesion en cada heartbeat y cierra si el usuario fue desactivado", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);
    const opened = await openServer({ orderStream: { heartbeatMs: 50 } });
    server = opened.server;
    const manager = getOrderStreamManager(opened.app);
    const controller = new AbortController();

    try {
      const response = await connectStream(opened.baseUrl, session.cookie, controller.signal);
      expect(response.status).toBe(200);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("El flujo SSE no tiene cuerpo");

      await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

      const content = await waitForStreamEnd(reader);
      expect(content).toContain(": connected");
      await waitForCondition(
        () => manager.count === 0,
        "El flujo no se cerro al desactivar usuario",
      );
    } finally {
      controller.abort();
      await waitForCondition(() => manager.count === 0, "El flujo SSE no se limpio").catch(
        () => undefined,
      );
    }
  });

  it("cierra el flujo SSE si el evento supera el buffer maximo", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);
    const opened = await openServer({
      orderStream: { maxBufferedBytes: 128, heartbeatMs: 60_000 },
    });
    server = opened.server;
    const manager = getOrderStreamManager(opened.app);
    const controller = new AbortController();

    try {
      const response = await connectStream(opened.baseUrl, session.cookie, controller.signal);
      expect(response.status).toBe(200);
      expect(manager.count).toBe(1);

      orderEvents.publish({
        type: "order.created",
        orderId: "order-buffer",
        orderNumber: "CC-BUFFER-LIMIT-TEST",
        status: "PENDING",
      });

      await waitForCondition(() => manager.count === 0, "El flujo no se cerro por buffer excedido");
    } finally {
      controller.abort();
      await waitForCondition(() => manager.count === 0, "El flujo SSE no se limpio").catch(
        () => undefined,
      );
    }
  });

  it("cierra los flujos SSE ordenadamente al apagar la instancia", async () => {
    const { user } = await createTestUser();
    const session = await createTestSession(user.id);
    const opened = await openServer();
    server = opened.server;
    const manager = getOrderStreamManager(opened.app);
    const controller = new AbortController();

    try {
      const response = await connectStream(opened.baseUrl, session.cookie, controller.signal);
      expect(response.status).toBe(200);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("El flujo SSE no tiene cuerpo");
      expect(manager.count).toBe(1);

      manager.closeAll();

      const content = await waitForStreamEnd(reader);
      expect(content).toContain(": connected");
      expect(manager.count).toBe(0);

      const rejected = await connectStream(opened.baseUrl, session.cookie);
      expect(rejected.status).toBe(503);
      expect(rejected.headers.get("retry-after")).toBeDefined();
      expect(await rejected.json()).toMatchObject({ error: { code: "SSE_UNAVAILABLE" } });
    } finally {
      controller.abort();
      await waitForCondition(() => manager.count === 0, "El flujo SSE no se limpio").catch(
        () => undefined,
      );
    }
  });
});
