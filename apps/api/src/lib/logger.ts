import type { IncomingMessage, ServerResponse } from "node:http";

import { Prisma } from "@cafe-creencia/database";
import pino from "pino";

import { env } from "../config/env.js";

type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

const SAFE_ERROR_MARKER: unique symbol = Symbol("safeErrorForLog");
const SAFE_ERROR_CODE_PATTERN = /^[A-Z0-9_]{1,64}$/;
const SAFE_ERROR_TYPE_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;

export type SafeLogError = {
  type: string;
  code?: string;
  [SAFE_ERROR_MARKER]?: true;
};

const safeCode = (value: unknown): string | undefined =>
  typeof value === "string" && SAFE_ERROR_CODE_PATTERN.test(value) ? value : undefined;

const withSafeCode = (type: string, code?: string): SafeLogError => ({
  type,
  ...(code ? { code } : {}),
});

const markSafe = (error: SafeLogError): SafeLogError => {
  Object.defineProperty(error, SAFE_ERROR_MARKER, { value: true, enumerable: false });
  return error;
};

const safeErrorType = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string" && SAFE_ERROR_TYPE_PATTERN.test(name)) {
      return name;
    }
  }

  return "UnknownError";
};

const safeErrorCode = (error: unknown): string | undefined => {
  if (typeof error === "object" && error !== null && "code" in error) {
    return safeCode((error as { code?: unknown }).code);
  }

  return undefined;
};

export const serializeErrorForLog = (error: unknown): SafeLogError => {
  if (
    typeof error === "object" &&
    error !== null &&
    (error as SafeLogError)[SAFE_ERROR_MARKER] === true
  ) {
    return error as SafeLogError;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return markSafe(withSafeCode("PrismaClientKnownRequestError", safeCode(error.code)));
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    return markSafe(withSafeCode("PrismaClientInitializationError", safeCode(error.errorCode)));
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return markSafe(withSafeCode("PrismaClientValidationError"));
  }

  if (error instanceof Prisma.PrismaClientUnknownRequestError) {
    return markSafe(withSafeCode("PrismaClientUnknownRequestError"));
  }

  if (error instanceof Prisma.PrismaClientRustPanicError) {
    return markSafe(withSafeCode("PrismaClientRustPanicError"));
  }

  return markSafe(withSafeCode(safeErrorType(error), safeErrorCode(error)));
};

type RouteAwareRequest = IncomingMessage & {
  baseUrl?: string;
  route?: { path?: unknown };
};

export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['set-cookie']",
  "req.headers['x-bot-service-secret']",
  "req.headers['x-csrf-token']",
  "headers.authorization",
  "headers.cookie",
  "headers['set-cookie']",
  "headers['x-bot-service-secret']",
  "headers['x-csrf-token']",
  "res.headers['set-cookie']",
  "req.query",
  "req.params",
  "req.body",
  "req.url",
  "req.originalUrl",
  "password",
  "currentPassword",
  "newPassword",
  "passwordHash",
  "token",
  "csrfToken",
  "sessionToken",
  "authorization",
  "cookie",
  "*.password",
  "*.currentPassword",
  "*.newPassword",
  "*.passwordHash",
  "*.token",
  "*.csrfToken",
  "*.sessionToken",
  "*.authorization",
  "*.cookie",
];

export const getSafeRequestRoute = (req: RouteAwareRequest): string => {
  const routePath = req.route?.path;

  if (typeof routePath !== "string") {
    return "unmatched";
  }

  const path = `${req.baseUrl ?? ""}${routePath}`;
  if (path.length === 0) {
    return "/";
  }

  return path.startsWith("/") ? path : `/${path}`;
};

export const serializeHttpRequest = (req: RouteAwareRequest) => ({
  method: req.method ?? "UNKNOWN",
  route: getSafeRequestRoute(req),
});

export const serializeHttpResponse = (res: ServerResponse) => ({
  statusCode: res.statusCode,
});

export const createLogger = (level: LogLevel, destination?: pino.DestinationStream) => {
  const options: pino.LoggerOptions = {
    level,
    base: { service: "cafe-creencia-api" },
    serializers: {
      err: serializeErrorForLog,
      error: serializeErrorForLog,
    },
    redact: {
      paths: [...REDACT_PATHS],
      censor: "[REDACTED]",
    },
  };

  return destination ? pino(options, destination) : pino(options);
};

export const createHttpLogger = (httpLogger: pino.Logger) => {
  return (req: RouteAwareRequest, res: ServerResponse, next: () => void) => {
    const startedAt = Date.now();
    let logged = false;

    const logRequest = (error?: Error) => {
      if (logged) {
        return;
      }
      logged = true;
      res.removeListener("finish", onFinish);
      res.removeListener("close", onFinish);
      res.removeListener("error", onError);

      const fields = {
        req: serializeHttpRequest(req),
        res: serializeHttpResponse(res),
        responseTime: Date.now() - startedAt,
      };

      if (error) {
        httpLogger.error({ ...fields, err: serializeErrorForLog(error) }, "request errored");
        return;
      }

      if (res.statusCode >= 500) {
        httpLogger.error(fields, "request completed");
        return;
      }

      httpLogger.info(fields, "request completed");
    };

    const onFinish = () => logRequest();
    const onError = (error: Error) => logRequest(error);

    res.once("finish", onFinish);
    res.once("close", onFinish);
    res.once("error", onError);

    next();
  };
};

export const logger = createLogger(env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL);
