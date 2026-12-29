import { createHash } from "node:crypto";

import type { Request, RequestHandler } from "express";
import rateLimit, { ipKeyGenerator, type RateLimitRequestHandler } from "express-rate-limit";

export type RateLimitName =
  | "apiIp"
  | "authIp"
  | "loginIp"
  | "loginIpAccount"
  | "authMeUser"
  | "authWriteUser"
  | "passwordUser"
  | "botIp"
  | "botWrite"
  | "botOrderCreate"
  | "botOrderUpdate"
  | "botNotification"
  | "catalogIp"
  | "adminIp"
  | "adminReadUser"
  | "adminWriteUser"
  | "healthIp"
  | "readinessIp"
  | "openApiIp"
  | "docsIp";

export interface RateLimitRule {
  limit: number;
  windowMs: number;
  skipSuccessfulRequests: boolean;
}

export type RateLimitOverrides = Partial<
  Record<RateLimitName, Partial<Pick<RateLimitRule, "limit" | "windowMs">>>
>;
export type RateLimiters = Record<RateLimitName, RateLimitRequestHandler>;

const MINUTE = 60_000;
const FIFTEEN_MINUTES = 15 * MINUTE;

export const DEFAULT_RATE_LIMITS: Record<RateLimitName, RateLimitRule> = {
  apiIp: { limit: 900, windowMs: MINUTE, skipSuccessfulRequests: false },
  authIp: { limit: 120, windowMs: MINUTE, skipSuccessfulRequests: false },
  loginIp: { limit: 30, windowMs: FIFTEEN_MINUTES, skipSuccessfulRequests: true },
  loginIpAccount: { limit: 10, windowMs: FIFTEEN_MINUTES, skipSuccessfulRequests: true },
  authMeUser: { limit: 300, windowMs: MINUTE, skipSuccessfulRequests: false },
  authWriteUser: { limit: 60, windowMs: MINUTE, skipSuccessfulRequests: false },
  passwordUser: { limit: 10, windowMs: FIFTEEN_MINUTES, skipSuccessfulRequests: false },
  botIp: { limit: 300, windowMs: MINUTE, skipSuccessfulRequests: false },
  botWrite: { limit: 180, windowMs: MINUTE, skipSuccessfulRequests: false },
  botOrderCreate: { limit: 60, windowMs: MINUTE, skipSuccessfulRequests: false },
  botOrderUpdate: { limit: 120, windowMs: MINUTE, skipSuccessfulRequests: false },
  botNotification: { limit: 120, windowMs: MINUTE, skipSuccessfulRequests: false },
  catalogIp: { limit: 120, windowMs: MINUTE, skipSuccessfulRequests: false },
  adminIp: { limit: 600, windowMs: MINUTE, skipSuccessfulRequests: false },
  adminReadUser: { limit: 300, windowMs: MINUTE, skipSuccessfulRequests: false },
  adminWriteUser: { limit: 120, windowMs: MINUTE, skipSuccessfulRequests: false },
  healthIp: { limit: 300, windowMs: MINUTE, skipSuccessfulRequests: false },
  readinessIp: { limit: 60, windowMs: MINUTE, skipSuccessfulRequests: false },
  openApiIp: { limit: 60, windowMs: MINUTE, skipSuccessfulRequests: false },
  docsIp: { limit: 120, windowMs: MINUTE, skipSuccessfulRequests: false },
};

const MESSAGES: Record<RateLimitName, string> = {
  apiIp: "Demasiadas solicitudes. Intenta de nuevo en un minuto.",
  authIp: "Demasiadas solicitudes de autenticacion. Intenta de nuevo en un minuto.",
  loginIp: "Demasiados intentos de inicio de sesion. Intenta mas tarde.",
  loginIpAccount: "Demasiados intentos de inicio de sesion. Intenta mas tarde.",
  authMeUser: "Demasiadas consultas de perfil. Intenta de nuevo en un minuto.",
  authWriteUser: "Demasiados cambios de perfil. Intenta de nuevo en un minuto.",
  passwordUser: "Demasiados intentos de cambio de contrasena. Intenta mas tarde.",
  botIp: "Demasiadas solicitudes. Intenta de nuevo en un minuto.",
  botWrite: "Demasiadas solicitudes de escritura. Intenta de nuevo en un minuto.",
  botOrderCreate: "Demasiadas creaciones de pedidos. Intenta de nuevo en un minuto.",
  botOrderUpdate: "Demasiadas actualizaciones de pedidos. Intenta de nuevo en un minuto.",
  botNotification: "Demasiadas solicitudes de notificaciones. Intenta de nuevo en un minuto.",
  catalogIp: "Demasiadas consultas al catalogo. Intenta de nuevo en un minuto.",
  adminIp: "Demasiadas solicitudes administrativas. Intenta de nuevo en un minuto.",
  adminReadUser: "Demasiadas consultas administrativas. Intenta de nuevo en un minuto.",
  adminWriteUser: "Demasiadas modificaciones administrativas. Intenta de nuevo en un minuto.",
  healthIp: "Demasiadas consultas de estado. Intenta de nuevo en un minuto.",
  readinessIp: "Demasiadas consultas de disponibilidad. Intenta de nuevo en un minuto.",
  openApiIp: "Demasiadas consultas de la especificacion. Intenta de nuevo en un minuto.",
  docsIp: "Demasiadas consultas de la documentacion. Intenta de nuevo en un minuto.",
};

const clientIp = (req: Request): string => ipKeyGenerator(req.ip ?? "unknown");

const ipKey = (prefix: string) => (req: Request) => `${prefix}:ip:${clientIp(req)}`;

const userKey = (prefix: string) => (req: Request) =>
  req.user ? `${prefix}:user:${req.user.id}` : `${prefix}:ip:${clientIp(req)}`;

const loginIpAccountKey = (req: Request): string => {
  const rawEmail = (req.body as { email?: unknown } | undefined)?.email;
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase().slice(0, 254) : "";
  const account = email ? createHash("sha256").update(email).digest("hex") : "missing-account";
  return `login-account:${clientIp(req)}:${account}`;
};

const KEY_GENERATORS: Record<RateLimitName, (req: Request) => string> = {
  apiIp: ipKey("api"),
  authIp: ipKey("auth"),
  loginIp: ipKey("login-ip"),
  loginIpAccount: loginIpAccountKey,
  authMeUser: userKey("auth-me"),
  authWriteUser: userKey("auth-write"),
  passwordUser: userKey("password"),
  botIp: ipKey("bot"),
  botWrite: ipKey("bot-write"),
  botOrderCreate: ipKey("bot-order-create"),
  botOrderUpdate: ipKey("bot-order-update"),
  botNotification: ipKey("bot-notification"),
  catalogIp: ipKey("catalog"),
  adminIp: ipKey("admin-ip"),
  adminReadUser: userKey("admin-read"),
  adminWriteUser: userKey("admin-write"),
  healthIp: ipKey("health"),
  readinessIp: ipKey("readiness"),
  openApiIp: ipKey("openapi"),
  docsIp: ipKey("docs"),
};

const RATE_LIMIT_NAMES = Object.keys(DEFAULT_RATE_LIMITS) as RateLimitName[];

export const createRateLimiters = (overrides: RateLimitOverrides = {}): RateLimiters =>
  RATE_LIMIT_NAMES.reduce<RateLimiters>((limiters, name) => {
    const defaults = DEFAULT_RATE_LIMITS[name];
    const rule = { ...defaults, ...overrides[name] };
    if (!Number.isFinite(rule.limit) || rule.limit < 1) {
      throw new Error(`Limite invalido para ${name}`);
    }
    if (!Number.isFinite(rule.windowMs) || rule.windowMs < 1) {
      throw new Error(`Ventana invalida para ${name}`);
    }

    limiters[name] = rateLimit({
      windowMs: rule.windowMs,
      limit: rule.limit,
      skipSuccessfulRequests: rule.skipSuccessfulRequests,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      validate: {
        xForwardedForHeader: false,
        forwardedHeader: false,
      },
      keyGenerator: KEY_GENERATORS[name],
      message: {
        error: {
          code: "RATE_LIMITED",
          message: MESSAGES[name],
        },
      },
    });

    return limiters;
  }, {} as RateLimiters);

export const rateLimitByName =
  (name: RateLimitName): RequestHandler =>
  (req, res, next) => {
    const limiters = (req.app.locals as { rateLimits?: RateLimiters }).rateLimits;
    const limiter = limiters?.[name];
    if (!limiter) {
      next(new Error(`Rate limiter no configurado: ${name}`));
      return;
    }

    limiter(req, res, next);
  };

export const rateLimitByMethod =
  (readName: RateLimitName, writeName: RateLimitName): RequestHandler =>
  (req, res, next) => {
    const name = req.method === "GET" || req.method === "HEAD" ? readName : writeName;
    rateLimitByName(name)(req, res, next);
  };
