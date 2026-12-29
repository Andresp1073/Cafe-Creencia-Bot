import { describe, expect, it } from "vitest";

import {
  getClearSessionCookieOptions,
  getCookieValue,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_PATH,
} from "../../src/utils/cookies.js";
import { csrfTokensMatch, generateCsrfToken } from "../../src/utils/csrf.js";

describe("cookies de sesion", () => {
  it("extrae la cookie de sesion entre varias cookies", () => {
    expect(
      getCookieValue("tema=oscuro; cc_session=abc.def.ghi; preferencia=1", SESSION_COOKIE_NAME),
    ).toBe("abc.def.ghi");
    expect(getCookieValue("tema=oscuro; cc_session=", SESSION_COOKIE_NAME)).toBeNull();
    expect(getCookieValue("tema=oscuro", SESSION_COOKIE_NAME)).toBeNull();
    expect(getCookieValue("sin-igual; cc_session=valor", SESSION_COOKIE_NAME)).toBe("valor");
    expect(getCookieValue(undefined, SESSION_COOKIE_NAME)).toBeNull();
  });

  it("configura la cookie HttpOnly, SameSite Strict y Secure en produccion", () => {
    const expiresAt = new Date("2030-01-01T00:00:00.000Z");
    const development = getSessionCookieOptions(expiresAt, false);
    expect(development).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: SESSION_COOKIE_PATH,
      expires: expiresAt,
    });

    const production = getSessionCookieOptions(expiresAt, true);
    expect(production.httpOnly).toBe(true);
    expect(production.secure).toBe(true);
    expect(production.sameSite).toBe("strict");
    expect(production.path).toBe("/api/v1");
  });

  it("limpia la cookie con los mismos atributos", () => {
    const cleared = getClearSessionCookieOptions(true);
    expect(cleared).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/api/v1",
    });
    expect(cleared.expires?.getTime()).toBe(0);
  });
});

describe("token CSRF", () => {
  it("genera tokens aleatorios y compara solo el token exacto", () => {
    const first = generateCsrfToken();
    const second = generateCsrfToken();

    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(43);
    expect(csrfTokensMatch(first, first)).toBe(true);
    expect(csrfTokensMatch(first, second)).toBe(false);
    expect(csrfTokensMatch("", first)).toBe(false);
    expect(csrfTokensMatch(`${first}x`, first)).toBe(false);
  });
});
