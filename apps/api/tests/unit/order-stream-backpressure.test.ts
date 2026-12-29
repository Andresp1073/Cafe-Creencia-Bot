import { EventEmitter } from "node:events";
import type { Request, Response } from "express";

import { describe, expect, it } from "vitest";

import { OrderStreamManager } from "../../src/lib/order-streams.js";
import { orderEvents } from "../../src/lib/order-events.js";
import { streamAdminOrdersHandler } from "../../src/modules/orders/orders.controller.js";

class FakeResponse extends EventEmitter {
  writableEnded = false;
  destroyed = false;
  writableLength = 0;
  statusCode = 200;
  writes = 0;
  readonly chunks: string[] = [];
  readonly headers = new Map<string, string>();

  constructor(private readonly falseOnWrite: number | null = null) {
    super();
  }

  status(code: number) {
    this.statusCode = code;
    return this;
  }

  setHeader(name: string, value: string) {
    this.headers.set(name.toLowerCase(), value);
    return this;
  }

  flushHeaders() {}

  write(chunk: string): boolean {
    this.writes += 1;
    this.chunks.push(chunk);
    this.writableLength += Buffer.byteLength(chunk, "utf8");
    return this.falseOnWrite === null || this.writes !== this.falseOnWrite;
  }

  end() {
    this.writableEnded = true;
    this.writableLength = 0;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.writableLength = 0;
    this.emit("close");
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const createRequest = (manager: OrderStreamManager) =>
  ({
    authSession: { id: "session-drain" },
    user: { id: "user-drain" },
    app: { locals: { orderStreams: manager } },
  }) as unknown as Request;

describe("backpressure del flujo SSE de pedidos", () => {
  it("destruye la conexion si el buffer no drena dentro del tiempo maximo", async () => {
    const manager = new OrderStreamManager({
      drainTimeoutMs: 25,
      heartbeatMs: 60_000,
      maxDurationMs: 60_000,
    });
    const res = new FakeResponse(2);

    try {
      streamAdminOrdersHandler(createRequest(manager), res as unknown as Response);
      expect(manager.count).toBe(1);
      expect(res.chunks[0]).toContain(": connected");

      orderEvents.publish({
        type: "order.created",
        orderId: "order-drain-timeout",
        orderNumber: "CC-DRAIN-1",
        status: "PENDING",
      });
      expect(res.writes).toBe(2);

      await wait(80);

      expect(res.destroyed).toBe(true);
      expect(manager.count).toBe(0);

      const writesAfterClose = res.writes;
      orderEvents.publish({
        type: "order.created",
        orderId: "order-drain-timeout-after",
        orderNumber: "CC-DRAIN-2",
        status: "PENDING",
      });
      expect(res.writes).toBe(writesAfterClose);
    } finally {
      if (!res.destroyed) res.emit("close");
      manager.closeAll();
      expect(manager.count).toBe(0);
    }
  });

  it("mantiene la conexion y cancela el cierre cuando el buffer drena a tiempo", async () => {
    const manager = new OrderStreamManager({
      drainTimeoutMs: 25,
      heartbeatMs: 60_000,
      maxDurationMs: 60_000,
    });
    const res = new FakeResponse(2);

    try {
      streamAdminOrdersHandler(createRequest(manager), res as unknown as Response);
      orderEvents.publish({
        type: "order.created",
        orderId: "order-drain-recovered",
        orderNumber: "CC-DRAIN-3",
        status: "PENDING",
      });
      expect(res.writes).toBe(2);

      res.emit("drain");
      await wait(80);

      expect(res.destroyed).toBe(false);
      expect(manager.count).toBe(1);
    } finally {
      if (!res.destroyed) res.emit("close");
      manager.closeAll();
      expect(manager.count).toBe(0);
    }
  });
});
