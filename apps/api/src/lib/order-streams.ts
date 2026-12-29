import type { Application, Response } from "express";

export interface OrderStreamConfig {
  maxPerUser: number;
  maxTotal: number;
  maxDurationMs: number;
  heartbeatMs: number;
  maxBufferedBytes: number;
  drainTimeoutMs: number;
}

export const DEFAULT_ORDER_STREAM_CONFIG: OrderStreamConfig = {
  maxPerUser: 3,
  maxTotal: 100,
  maxDurationMs: 30 * 60 * 1000,
  heartbeatMs: 25_000,
  maxBufferedBytes: 256 * 1024,
  drainTimeoutMs: 5_000,
};

export type OrderStreamAdmission =
  { ok: true; id: number } | { ok: false; reason: "USER_LIMIT" | "TOTAL_LIMIT" | "SHUTTING_DOWN" };

interface OrderStreamEntry {
  id: number;
  userId: string;
  sessionId: string;
  res: Response;
  close: (() => void) | null;
}

export class OrderStreamManager {
  readonly config: OrderStreamConfig;
  private readonly entries = new Map<number, OrderStreamEntry>();
  private readonly userCounts = new Map<string, number>();
  private nextId = 1;
  private shuttingDown = false;

  constructor(overrides: Partial<OrderStreamConfig> = {}) {
    this.config = { ...DEFAULT_ORDER_STREAM_CONFIG, ...overrides };
    for (const [key, value] of Object.entries(this.config)) {
      if (!Number.isFinite(value) || value < 1) {
        throw new Error(`Configuracion SSE invalida: ${key}`);
      }
    }
  }

  get count(): number {
    return this.entries.size;
  }

  countForUser(userId: string): number {
    return this.userCounts.get(userId) ?? 0;
  }

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  admit(userId: string, sessionId: string, res: Response): OrderStreamAdmission {
    if (this.shuttingDown) {
      return { ok: false, reason: "SHUTTING_DOWN" };
    }
    if (this.countForUser(userId) >= this.config.maxPerUser) {
      return { ok: false, reason: "USER_LIMIT" };
    }
    if (this.entries.size >= this.config.maxTotal) {
      return { ok: false, reason: "TOTAL_LIMIT" };
    }

    const id = this.nextId;
    this.nextId += 1;
    this.entries.set(id, { id, userId, sessionId, res, close: null });
    this.userCounts.set(userId, this.countForUser(userId) + 1);
    return { ok: true, id };
  }

  setCloseHandler(id: number, close: () => void): void {
    const entry = this.entries.get(id);
    if (!entry) {
      close();
      return;
    }

    entry.close = close;
    if (this.shuttingDown) {
      close();
    }
  }

  release(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }

    this.entries.delete(id);
    const remaining = this.countForUser(entry.userId) - 1;
    if (remaining > 0) {
      this.userCounts.set(entry.userId, remaining);
    } else {
      this.userCounts.delete(entry.userId);
    }
    entry.close = null;
  }

  closeAll(): void {
    this.shuttingDown = true;
    for (const entry of [...this.entries.values()]) {
      if (entry.close) {
        entry.close();
      } else {
        if (!entry.res.writableEnded && !entry.res.destroyed) {
          entry.res.end();
        }
        this.release(entry.id);
      }
    }
  }
}

export const getOrderStreamManager = (app: Application): OrderStreamManager => {
  const manager = (app.locals as { orderStreams?: unknown }).orderStreams;
  if (!(manager instanceof OrderStreamManager)) {
    throw new Error("El gestor de flujos de pedidos no esta configurado");
  }
  return manager;
};
