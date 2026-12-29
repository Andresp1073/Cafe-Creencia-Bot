import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";

import { env } from "../../src/config/env.js";
import { AppError } from "../../src/utils/app-error.js";
import {
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
  signAccessToken,
  verifyAccessToken,
} from "../../src/utils/jwt.js";
import { hashPassword, verifyPassword } from "../../src/utils/password.js";

describe("password", () => {
  it("hashea y verifica una contrasena", async () => {
    const hash = await hashPassword("Secreta123!");
    expect(hash).not.toBe("Secreta123!");
    await expect(verifyPassword("Secreta123!", hash)).resolves.toBe(true);
    await expect(verifyPassword("incorrecta", hash)).resolves.toBe(false);
  });
});

describe("jwt", () => {
  it("firma y verifica un token valido", () => {
    const { token, expiresAt } = signAccessToken({ sub: "user-1", sid: "session-1" });
    const decoded = verifyAccessToken(token);

    expect(decoded.sub).toBe("user-1");
    expect(decoded.sid).toBe("session-1");
    expect(decoded.exp).toBe(Math.floor(expiresAt.getTime() / 1000));
  });

  it("firma con HS256 y solo incluye identidad de usuario y sesion", () => {
    const { token } = signAccessToken({ sub: "user-1", sid: "session-1" });
    const complete = jwt.decode(token, { complete: true });

    expect(complete?.header.alg).toBe("HS256");
    expect(complete?.payload).toMatchObject({
      sub: "user-1",
      sid: "session-1",
      iss: JWT_ISSUER,
      aud: JWT_AUDIENCE,
    });
    expect(complete?.payload).not.toHaveProperty("email");
    expect(complete?.payload).not.toHaveProperty("role");
  });

  it("rechaza un token manipulado", () => {
    const { token } = signAccessToken({ sub: "user-1", sid: "session-1" });
    const tampered = `${token.slice(0, -2)}xx`;

    try {
      verifyAccessToken(tampered);
      expect.unreachable("El token manipulado no deberia ser valido");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).statusCode).toBe(401);
    }
  });

  const signWith = (payload: Record<string, unknown>, options: jwt.SignOptions = {}): string =>
    jwt.sign(payload, env.JWT_SECRET, {
      algorithm: "HS256",
      subject: "user-1",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: "1h",
      ...options,
    });

  it("rechaza tokens con emisor, audiencia, algoritmo o claims invalidos", () => {
    const validPayload = { sid: "session-1" };
    const invalidTokens = [
      signWith(validPayload, { issuer: "otro-emisor" }),
      signWith(validPayload, { audience: "otra-audiencia" }),
      signWith(validPayload, { algorithm: "HS512" }),
      signWith(validPayload, { expiresIn: -1 }),
      signWith({}),
      signWith({ sid: "" }),
      signWith(validPayload, { subject: "" }),
    ];

    for (const token of invalidTokens) {
      expect(() => verifyAccessToken(token)).toThrow(AppError);
    }
  });

  it("rechaza un token firmado con otro secreto", () => {
    const token = jwt.sign({ sid: "session-1" }, "otro-secreto", {
      algorithm: JWT_ALGORITHM,
      subject: "user-1",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: "1h",
    });

    expect(() => verifyAccessToken(token)).toThrow(AppError);
  });
});
