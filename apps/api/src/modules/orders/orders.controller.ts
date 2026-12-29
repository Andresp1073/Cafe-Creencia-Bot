import type { Request, Response } from "express";

import { getOrderStreamManager } from "../../lib/order-streams.js";
import { findActiveSession } from "../../lib/sessions.js";
import { sessionEvents } from "../../lib/session-events.js";
import { orderEvents } from "../../lib/order-events.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { parseBody, parseParams, parseQuery } from "../../utils/validation.js";
import {
  adminOrderStatusUpdateSchema,
  orderIdParamSchema,
  orderQuerySchema,
} from "./orders.schemas.js";
import {
  getAdminOrder,
  getAdminOrdersSummary,
  listAdminOrders,
  updateAdminOrderStatus,
} from "./orders.service.js";

export const streamAdminOrdersHandler = (req: Request, res: Response) => {
  const sessionId = req.authSession!.id;
  const userId = req.user!.id;
  const manager = getOrderStreamManager(req.app);
  const config = manager.config;
  const admission = manager.admit(userId, sessionId, res);

  if (!admission.ok) {
    const shuttingDown = admission.reason === "SHUTTING_DOWN";
    res.setHeader("Retry-After", shuttingDown ? "30" : "10");
    res.status(shuttingDown ? 503 : 429).json({
      error: {
        code: shuttingDown ? "SSE_UNAVAILABLE" : "SSE_CONNECTION_LIMIT",
        message: shuttingDown
          ? "El servicio de eventos se esta cerrando. Intenta reconectar."
          : "Se alcanzo el limite de conexiones en tiempo real. Intenta mas tarde.",
      },
    });
    return;
  }

  const streamId = admission.id;
  let closed = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  let durationTimer: ReturnType<typeof setTimeout> | undefined;
  let drainTimer: ReturnType<typeof setTimeout> | undefined;
  let awaitingDrain = false;
  let unsubscribeOrders: () => void = () => undefined;
  let unsubscribeSessions: () => void = () => undefined;

  const onDrain = () => {
    awaitingDrain = false;
    if (drainTimer) {
      clearTimeout(drainTimer);
      drainTimer = undefined;
    }
  };

  const cleanup = () => {
    if (closed) {
      return;
    }

    closed = true;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = undefined;
    }
    if (durationTimer) {
      clearTimeout(durationTimer);
      durationTimer = undefined;
    }
    if (drainTimer) {
      clearTimeout(drainTimer);
      drainTimer = undefined;
    }
    awaitingDrain = false;
    res.removeListener("drain", onDrain);
    res.removeListener("close", onDisconnect);
    res.removeListener("error", onDisconnect);
    unsubscribeOrders();
    unsubscribeSessions();
    manager.release(streamId);
  };

  const closeStream = (destroySocket = false) => {
    if (closed) {
      return;
    }

    cleanup();
    if (res.writableEnded || res.destroyed) {
      return;
    }
    if (destroySocket) {
      res.destroy();
    } else {
      res.end();
    }
  };

  function onDisconnect() {
    cleanup();
  }

  const write = (chunk: string) => {
    if (closed || res.writableEnded || res.destroyed) {
      return;
    }

    const chunkBytes = Buffer.byteLength(chunk, "utf8");
    if (res.writableLength + chunkBytes > config.maxBufferedBytes) {
      closeStream(true);
      return;
    }

    let writable: boolean;
    try {
      writable = res.write(chunk);
    } catch {
      closeStream(true);
      return;
    }

    if (!writable && !awaitingDrain) {
      awaitingDrain = true;
      res.once("drain", onDrain);
      drainTimer = setTimeout(() => {
        drainTimer = undefined;
        if (!closed && awaitingDrain) {
          closeStream(true);
        }
      }, config.drainTimeoutMs);
      drainTimer.unref?.();
    }
  };

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
  res.on("close", onDisconnect);
  res.on("error", onDisconnect);
  manager.setCloseHandler(streamId, () => closeStream(false));

  write(": connected\n\n");

  if (!closed) {
    unsubscribeOrders = orderEvents.subscribe((event) => {
      write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    });

    unsubscribeSessions = sessionEvents.subscribe((revokedSessionId) => {
      if (revokedSessionId === sessionId) {
        closeStream(false);
      }
    });

    const revalidateSession = async () => {
      if (closed) {
        return;
      }

      try {
        const session = await findActiveSession(sessionId, userId);
        if (!session) {
          closeStream(false);
          return;
        }

        write(": heartbeat\n\n");
      } catch {
        closeStream(true);
      }
    };

    heartbeatTimer = setInterval(() => {
      void revalidateSession();
    }, config.heartbeatMs);
    heartbeatTimer.unref?.();

    durationTimer = setTimeout(() => {
      closeStream(false);
    }, config.maxDurationMs);
    durationTimer.unref?.();
  }
};

export const listAdminOrdersHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(orderQuerySchema, req);
  const result = await listAdminOrders(query);
  res.status(200).json(result);
});

export const getAdminOrdersSummaryHandler = asyncHandler(async (_req: Request, res: Response) => {
  const summary = await getAdminOrdersSummary();
  res.status(200).json({ data: summary });
});

export const getAdminOrderHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(orderIdParamSchema, req);
  const order = await getAdminOrder(id);
  res.status(200).json({ data: order });
});

export const updateAdminOrderStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(orderIdParamSchema, req);
  const input = parseBody(adminOrderStatusUpdateSchema, req);
  const result = await updateAdminOrderStatus(id, input, {
    id: req.user!.id,
    name: req.user!.name,
  });
  res.status(200).json({ data: result.order, meta: { changed: result.changed } });
});
