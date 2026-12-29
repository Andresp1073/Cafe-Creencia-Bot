import type { RequestHandler } from "express";

import { corsOrigins } from "../config/env.js";
import { AppError, unauthorized } from "../utils/app-error.js";
import { CSRF_TOKEN_HEADER, csrfTokensMatch } from "../utils/csrf.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const isSafeMethod = (method: string): boolean => SAFE_METHODS.has(method.toUpperCase());

export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  if (isSafeMethod(req.method)) {
    next();
    return;
  }

  const origin = req.get("origin");

  if (!origin || !corsOrigins.includes(origin)) {
    next(new AppError("Origen no permitido", 403, "ORIGIN_NOT_ALLOWED"));
    return;
  }

  next();
};

const assertCsrfToken = (req: Parameters<RequestHandler>[0]): void => {
  if (!req.authSession) {
    throw unauthorized("No autenticado");
  }

  const provided = req.get(CSRF_TOKEN_HEADER);

  if (!provided || !csrfTokensMatch(provided, req.authSession.csrfToken)) {
    throw new AppError("Token CSRF invalido o ausente", 403, "CSRF_INVALID");
  }
};

export const requireCsrfToken: RequestHandler = (req, _res, next) => {
  if (isSafeMethod(req.method)) {
    next();
    return;
  }

  try {
    assertCsrfToken(req);
    next();
  } catch (error) {
    next(error);
  }
};

export const requireCsrfTokenIfAuthenticated: RequestHandler = (req, _res, next) => {
  if (isSafeMethod(req.method) || !req.authSession) {
    next();
    return;
  }

  try {
    assertCsrfToken(req);
    next();
  } catch (error) {
    next(error);
  }
};
