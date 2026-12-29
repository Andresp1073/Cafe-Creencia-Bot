import type { Request, RequestHandler } from "express";

import { findActiveSession } from "../lib/sessions.js";
import { forbidden, unauthorized } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { getCookieValue, SESSION_COOKIE_NAME } from "../utils/cookies.js";
import { verifyAccessToken } from "../utils/jwt.js";

const resolveSession = async (req: Request) => {
  const token = getCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);

  if (!token) {
    return null;
  }

  let payload: ReturnType<typeof verifyAccessToken>;

  try {
    payload = verifyAccessToken(token);
  } catch {
    return null;
  }

  return findActiveSession(payload.sid, payload.sub);
};

const attachSession = (
  req: Request,
  session: NonNullable<Awaited<ReturnType<typeof resolveSession>>>,
) => {
  req.user = session.user;
  req.authSession = {
    id: session.id,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  };
};

export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const session = await resolveSession(req);

  if (!session) {
    throw unauthorized("Sesion no valida o expirada");
  }

  attachSession(req, session);
  next();
});

export const optionalAuthenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const session = await resolveSession(req);

  if (session) {
    attachSession(req, session);
  }

  next();
});

export const authorize =
  (...roles: NonNullable<Request["user"]>["role"][]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(forbidden("No tienes permisos para esta operacion"));
      return;
    }

    next();
  };
