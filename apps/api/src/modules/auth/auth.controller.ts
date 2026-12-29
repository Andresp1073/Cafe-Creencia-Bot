import type { Request, Response } from "express";

import { env } from "../../config/env.js";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  getClearSessionCookieOptions,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "../../utils/cookies.js";
import { parseBody } from "../../utils/validation.js";
import { changePasswordSchema, loginSchema, updateProfileSchema } from "./auth.schemas.js";
import { changePassword, getProfile, login, logout, updateProfile } from "./auth.service.js";

const isProduction = () => env.NODE_ENV === "production";

export const loginHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(loginSchema, req);
  const result = await login(input);
  res.cookie(
    SESSION_COOKIE_NAME,
    result.token,
    getSessionCookieOptions(result.expiresAt, isProduction()),
  );
  res.status(200).json({
    data: {
      user: result.user,
      csrfToken: result.csrfToken,
    },
  });
});

export const logoutHandler = asyncHandler(async (req: Request, res: Response) => {
  if (req.authSession) {
    await logout(req.authSession.id);
  }

  res.cookie(SESSION_COOKIE_NAME, "", getClearSessionCookieOptions(isProduction()));
  res.status(200).json({ data: { loggedOut: true } });
});

export const meHandler = asyncHandler(async (req: Request, res: Response) => {
  const profile = await getProfile(req.user!.id);
  res.status(200).json({
    data: {
      user: profile,
      csrfToken: req.authSession!.csrfToken,
    },
  });
});

export const updateProfileHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(updateProfileSchema, req);
  const profile = await updateProfile(req.user!.id, input);
  res.status(200).json({ data: profile });
});

export const changePasswordHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(changePasswordSchema, req);
  const result = await changePassword(req.user!.id, input);
  res.cookie(
    SESSION_COOKIE_NAME,
    result.token,
    getSessionCookieOptions(result.expiresAt, isProduction()),
  );
  res.status(200).json({
    data: {
      changed: true,
      user: result.user,
      csrfToken: result.csrfToken,
    },
  });
});
