import { describe, expect, it } from "vitest";

import { parseEnv } from "../../src/config/env.js";

const SYNTHETIC_DATABASE_URL =
  "postgresql://cafe_creencia:SyntheticDbPass0123456789@localhost:5433/cafe_creencia?schema=public";
const SYNTHETIC_JWT_SECRET = "Q2FmZUNyZWVuY2lhSnd0U2VjcmV0U2ludGV0aWNvMDEyMzQ1Njc4OQ";
const SYNTHETIC_BOT_SECRET = "Q2FmZUNyZWVuY2lhQm90U2VjcmV0U2ludGV0aWNvMDEyMzQ1";

const productionEnv = {
  NODE_ENV: "production",
  DATABASE_URL: SYNTHETIC_DATABASE_URL,
  JWT_SECRET: SYNTHETIC_JWT_SECRET,
  BOT_SERVICE_SECRET: SYNTHETIC_BOT_SECRET,
};

describe("parseEnv", () => {
  it("acepta valores de ejemplo en desarrollo para no romper el arranque local", () => {
    const env = parseEnv({
      NODE_ENV: "development",
      DATABASE_URL:
        "postgresql://cafe_creencia:change_me@localhost:5433/cafe_creencia?schema=public",
      JWT_SECRET: "replace_with_a_long_random_secret_at_least_32_chars",
      BOT_SERVICE_SECRET: "replace_with_a_shared_bot_secret",
    });

    expect(env.NODE_ENV).toBe("development");
    expect(env.BOT_SERVICE_SECRET).toBe("replace_with_a_shared_bot_secret");
  });

  it("acepta secretos sinteticos robustos en produccion", () => {
    const env = parseEnv(productionEnv);

    expect(env.NODE_ENV).toBe("production");
    expect(env.DATABASE_URL).toBe(SYNTHETIC_DATABASE_URL);
    expect(env.JWT_SECRET).toBe(SYNTHETIC_JWT_SECRET);
    expect(env.BOT_SERVICE_SECRET).toBe(SYNTHETIC_BOT_SECRET);
  });

  it.each([
    "change_me",
    "changeme",
    "change-me",
    "reemplazar",
    "tu_secreto_sintetico_para_pruebas",
    "your_secret_for_tests_synthetic",
    "replace_with_a_long_random_secret",
    "valor_de_ejemplo_sintetico",
  ])("rechaza el placeholder %s en JWT_SECRET durante produccion", (marker) => {
    const sentinel = "SINTETICO_NO_DEBE_APARECER";
    const value = `${marker}_${sentinel}`.padEnd(64, "x");

    expect(() => parseEnv({ ...productionEnv, JWT_SECRET: value })).toThrow(
      /JWT_SECRET no puede usar un valor de ejemplo en produccion/,
    );

    let message = "";
    try {
      parseEnv({ ...productionEnv, JWT_SECRET: value });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toContain(sentinel);
  });

  it("rechaza placeholders en DATABASE_URL y BOT_SERVICE_SECRET durante produccion", () => {
    expect(() =>
      parseEnv({
        ...productionEnv,
        DATABASE_URL:
          "postgresql://cafe_creencia:change_me@localhost:5433/cafe_creencia?schema=public",
      }),
    ).toThrow(/DATABASE_URL no puede usar un valor de ejemplo en produccion/);

    expect(() =>
      parseEnv({
        ...productionEnv,
        BOT_SERVICE_SECRET: "replace_with_a_shared_bot_secret_sintetico",
      }),
    ).toThrow(/BOT_SERVICE_SECRET no puede usar un valor de ejemplo en produccion/);
  });

  it("exige BOT_SERVICE_SECRET no vacio en produccion", () => {
    expect(() => parseEnv({ ...productionEnv, BOT_SERVICE_SECRET: undefined })).toThrow(
      /BOT_SERVICE_SECRET es obligatorio en produccion/,
    );
    expect(() => parseEnv({ ...productionEnv, BOT_SERVICE_SECRET: "" })).toThrow(
      /BOT_SERVICE_SECRET es obligatorio en produccion/,
    );
  });

  it("rechaza secretos demasiado cortos en produccion", () => {
    expect(() => parseEnv({ ...productionEnv, JWT_SECRET: "sintetico-corto" })).toThrow(
      /JWT_SECRET debe tener al menos 32 caracteres/,
    );
    expect(() => parseEnv({ ...productionEnv, BOT_SERVICE_SECRET: "sintetico-corto" })).toThrow(
      /BOT_SERVICE_SECRET/,
    );
  });

  it("resuelve el puerto desde API_PORT, con respaldo en PORT de Railway y 3000 por defecto", () => {
    expect(parseEnv(productionEnv).API_PORT).toBe(3000);
    expect(parseEnv({ ...productionEnv, PORT: "8123" }).API_PORT).toBe(8123);
    expect(parseEnv({ ...productionEnv, API_PORT: "4000", PORT: "8123" }).API_PORT).toBe(4000);
    expect(parseEnv({ ...productionEnv, PORT: "" }).API_PORT).toBe(3000);
    expect(() => parseEnv({ ...productionEnv, PORT: "0" })).toThrow(/PORT/);
    expect(() => parseEnv({ ...productionEnv, PORT: "70000" })).toThrow(/PORT/);
  });

  it("desactiva TRUST_PROXY por defecto y acepta IPs o CIDR explicitos", () => {
    expect(parseEnv(productionEnv).TRUST_PROXY).toEqual([]);
    expect(parseEnv({ ...productionEnv, TRUST_PROXY: "" }).TRUST_PROXY).toEqual([]);
    expect(
      parseEnv({ ...productionEnv, TRUST_PROXY: "127.0.0.1, 10.0.0.0/8, ::1" }).TRUST_PROXY,
    ).toEqual(["127.0.0.1", "10.0.0.0/8", "::1"]);
  });

  it.each(["true", "loopback", "0.0.0.0/0", "::/0", "10.0.0.0/99", "proxy-invalido"])(
    "rechaza TRUST_PROXY=%s en la configuracion",
    (value) => {
      expect(() => parseEnv({ ...productionEnv, TRUST_PROXY: value })).toThrow(/TRUST_PROXY/);
    },
  );
});
