import type { CookieOptions } from "express";

export const SESSION_COOKIE_NAME = "cc_session";
export const SESSION_COOKIE_PATH = "/api/v1";

export const getCookieValue = (cookieHeader: string | undefined, name: string): string | null => {
  if (!cookieHeader) {
    return null;
  }

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }

    if (part.slice(0, separator).trim() !== name) {
      continue;
    }

    const value = part.slice(separator + 1).trim();
    return value.length > 0 ? value : null;
  }

  return null;
};

export const getSessionCookieOptions = (expiresAt: Date, isProduction: boolean): CookieOptions => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: "strict",
  path: SESSION_COOKIE_PATH,
  expires: expiresAt,
});

export const getClearSessionCookieOptions = (isProduction: boolean): CookieOptions => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: "strict",
  path: SESSION_COOKIE_PATH,
  expires: new Date(0),
});
