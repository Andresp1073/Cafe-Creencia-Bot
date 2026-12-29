import jwt from "jsonwebtoken";

import { env } from "../config/env.js";
import { unauthorized } from "./app-error.js";

export const JWT_ISSUER = "cafe-creencia-api";
export const JWT_AUDIENCE = "cafe-creencia-admin";
export const JWT_ALGORITHM = "HS256" as const;

export interface AccessTokenPayload {
  sub: string;
  sid: string;
}

export interface VerifiedAccessToken extends AccessTokenPayload {
  exp: number;
}

export const signAccessToken = (
  payload: AccessTokenPayload,
): { token: string; expiresAt: Date } => {
  const token = jwt.sign({ sid: payload.sid }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    subject: payload.sub,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });

  const decoded = jwt.decode(token);

  if (!decoded || typeof decoded === "string" || typeof decoded.exp !== "number") {
    throw new Error("No se pudo determinar la expiracion del token");
  }

  return { token, expiresAt: new Date(decoded.exp * 1000) };
};

export const verifyAccessToken = (token: string): VerifiedAccessToken => {
  let decoded: string | jwt.JwtPayload;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  } catch {
    throw unauthorized("Token invalido o expirado");
  }

  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.sid !== "string" ||
    typeof decoded.exp !== "number" ||
    decoded.sub.length === 0 ||
    decoded.sid.length === 0
  ) {
    throw unauthorized("Token invalido o expirado");
  }

  return {
    sub: decoded.sub,
    sid: decoded.sid,
    exp: decoded.exp,
  };
};
